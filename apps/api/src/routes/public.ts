// Customer-facing endpoints. NO authentication — these power the public
// /m/[slug] landing page where a customer scans a QR, fills in their details,
// and gets a wallet pass added to their phone.
//
// Tenant scoping is enforced by the slug: every lookup / write is scoped to
// the merchant that owns the slug. We never accept a merchant id from the
// client.

import { randomBytes, randomUUID } from "node:crypto";
import { Router, type Request, type Response } from "express";
import type { ResultSetHeader, RowDataPacket } from "mysql2";
import {
  CardDesignInput,
  type CardDesign,
  PublicEnrolInput,
  type PointsCardState,
  type PublicCardView,
  type PublicEnrolResult,
  type PublicMerchant,
  type StampCardState,
  isPublishableReviewUrl,
  REVIEW_PROMPT_WINDOW_DAYS,
} from "@onusclub/shared";
import type {
  AppleCardForWallet,
  AppleProgramForWallet,
} from "../wallet-apple/state.js";
import { pool } from "../db/pool.js";
import { logger } from "../logger.js";
import { env } from "../config.js";
import { ApiError } from "../errors.js";
import { syncCardToWallet } from "../cards/operations.js";
import { buildSaveJwt, saveUrl } from "../wallet/loyalty.js";
import { buildHeroPng } from "../card-art/raster.js";
import { loadBannerUrl, loadCardArt, loadStampImageUrl } from "../merchants/banner.js";
import { objectOnCurrentIssuer } from "../wallet/state.js";
import { loadMerchantLocations } from "../merchants/locations.js";
import { publicEnrolLimiter } from "../http/rate-limit.js";
import { verifyGoogleIdToken } from "../auth/google.js";
import { loadLogoUrl } from "../merchants/logo.js";
import { findBlock } from "../customers/blocks.js";

export const publicRouter: Router = Router();

interface MerchantRow extends RowDataPacket {
  id: string;
  business_name: string;
  brand_color: string | null;
  public_slug: string;
  status: "active" | "suspended" | "trial";
}

interface ProgramRow extends RowDataPacket {
  id: string;
  name: string;
  program_type: "stamp" | "points";
  config_json: unknown;
  reward_text: string;
}

interface CustomerRow extends RowDataPacket {
  id: string;
}

interface CardLookupRow extends RowDataPacket {
  id: string;
  /**
   * Needed so the enrol response can hand back a token for the Apple pass.
   * Before Day 31 this SELECT fetched only `id`, so the "welcome back" path
   * had no token to return and the success screen could only ever offer
   * Google Wallet. See the comment on PublicEnrolResult.qrToken.
   */
  qr_token: string;
}

function parseJson<T>(value: unknown): T {
  return typeof value === "string" ? (JSON.parse(value) as T) : (value as T);
}

// GET /v1/public/m/:slug — merchant + active programs for the public page.
publicRouter.get(
  "/m/:slug",
  async (req: Request, res: Response<PublicMerchant>) => {
    const [merchants] = await pool.execute<MerchantRow[]>(
      `SELECT id, business_name, brand_color, public_slug, status
         FROM merchants WHERE public_slug = ? LIMIT 1`,
      [req.params.slug]
    );
    if (merchants.length === 0) throw ApiError.notFound("merchant not found");
    const m = merchants[0];
    if (m.status === "suspended") throw ApiError.notFound("merchant not found");

    const [programs] = await pool.execute<ProgramRow[]>(
      `SELECT id, name, program_type, config_json, reward_text
         FROM loyalty_programs
        WHERE merchant_id = ? AND active = TRUE AND program_type = 'stamp'
        ORDER BY created_at DESC`,
      [m.id]
    );

    return res.json({
      businessName: m.business_name,
      brandColor: m.brand_color,
      // Derived, not stored — see merchants/logo.ts.
      logoUrl: await loadLogoUrl(m.id),
      bannerUrl: await loadBannerUrl(m.id),
      stampImageUrl: await loadStampImageUrl(m.id),
      publicSlug: m.public_slug,
      programs: programs.map((p) => {
        const cfg = parseJson<{ stamps_required?: number; design?: unknown }>(p.config_json);
        return {
          id: p.id,
          name: p.name,
          stampsRequired: cfg.stamps_required ?? 0,
          rewardText: p.reward_text,
          // Leniently parsed, like the card page: a bad blob shows defaults.
          design: CardDesignInput.safeParse(cfg.design ?? {}).data ?? null,
        };
      }),
    });
  }
);

// POST /v1/public/m/:slug/enrol — customer-facing self-enrolment.
publicRouter.post(
  "/m/:slug/enrol",
  // The only unauthenticated write that creates rows — so the only one where
  // abuse fills a café's customer list with junk.
  publicEnrolLimiter,
  async (req: Request, res: Response<PublicEnrolResult>) => {
    const input = PublicEnrolInput.parse(req.body);

    // ---- Identity (Day 29) --------------------------------------------
    //
    // 🚨 When a Google token is present it is the ONLY source of name and
    // email, and whatever the body sent for those two is discarded.
    //
    // The failure this prevents: a caller presenting their own perfectly valid
    // Google token alongside somebody else's email address. If the handler
    // merely *checked* that the token verified and then went on using
    // `input.email`, that caller would be enrolled under an address they do
    // not control — and would then be matched to it by the dedupe below, and
    // receive that person's card invite. Verifying a token proves who the
    // caller is; it says nothing about any other field they sent.
    //
    // Resolved into locals before any database work, so nothing downstream can
    // reach for input.name / input.email by accident.
    let name: string;
    let email: string | undefined;
    if (input.googleIdToken) {
      const identity = await verifyGoogleIdToken(input.googleIdToken);
      // Google's display name can be absent on a bare account. Falling back to
      // the local part of the address beats storing null, which would render
      // as an empty row in the café's customer list.
      name = identity.name ?? identity.email.split("@")[0];
      email = identity.email;
    } else {
      // The zod refine guarantees both of these when there is no token.
      name = input.name as string;
      email = input.email;
    }
    const phone = input.phone;

    const [merchants] = await pool.execute<MerchantRow[]>(
      `SELECT id, business_name, brand_color, public_slug, status
         FROM merchants WHERE public_slug = ? LIMIT 1`,
      [req.params.slug]
    );
    if (merchants.length === 0) throw ApiError.notFound("merchant not found");
    const m = merchants[0];
    if (m.status === "suspended") throw ApiError.notFound("merchant not found");
    const merchantId = m.id;

    // ---- Block list (Day 32) ------------------------------------------
    //
    // Before anything is created. A block is only real if it survives the
    // person simply enrolling again, which is what this check is for — the
    // card status alone would let them start a fresh card.
    //
    // 🚨 Hashes `email`, which on the Google path came from the VERIFIED
    // token and not the request body. Checking the body's email here would be
    // bypassed by sending a different one while presenting a valid token —
    // the same trap Day 29 closed for identity.
    const block = await findBlock(merchantId, email, phone);
    if (block) {
      // Deliberately vague, and deliberately not 403. Telling a stranger at a
      // counter that this address is blocked discloses something about
      // someone else's standing with the café; and a café owner who wants to
      // explain can do it in person.
      logger.info(
        { merchantId, platformWide: block.blockedPlatformWide },
        "enrolment refused: blocked customer"
      );
      throw ApiError.badRequest(
        "We can't create a card for you here. Please ask a member of staff."
      );
    }

    // Verify the selected program belongs to this merchant.
    const [programs] = await pool.execute<ProgramRow[]>(
      `SELECT id, name, program_type, config_json, reward_text
         FROM loyalty_programs
        WHERE id = ? AND merchant_id = ? AND active = TRUE LIMIT 1`,
      [input.programId, merchantId]
    );
    if (programs.length === 0) throw ApiError.notFound("program not found");

    const conn = await pool.getConnection();
    try {
      await conn.beginTransaction();

      // Match an existing customer by phone or email to avoid duplicates when
      // the same person scans the QR twice.
      let customerId: string | null = null;
      if (email) {
        const [rows] = await conn.execute<CustomerRow[]>(
          `SELECT id FROM customers WHERE merchant_id = ? AND email = ? LIMIT 1`,
          [merchantId, email]
        );
        if (rows.length > 0) customerId = rows[0].id;
      }
      if (!customerId && phone) {
        const [rows] = await conn.execute<CustomerRow[]>(
          `SELECT id FROM customers WHERE merchant_id = ? AND phone = ? LIMIT 1`,
          [merchantId, phone]
        );
        if (rows.length > 0) customerId = rows[0].id;
      }

      const isExistingCustomer = customerId !== null;

      if (!customerId) {
        customerId = randomUUID();
        await conn.execute<ResultSetHeader>(
          `INSERT INTO customers (id, merchant_id, name, phone, email, birthday)
           VALUES (?, ?, ?, ?, ?, ?)`,
          [
            customerId,
            merchantId,
            name,
            phone ?? null,
            email ?? null,
            input.birthday ?? null,
          ]
        );
      }

      // If they already have an active card for this program, return it (no
      // duplicate enrolment).
      const [existingCards] = await conn.execute<CardLookupRow[]>(
        `SELECT id, qr_token FROM loyalty_cards
          WHERE customer_id = ? AND program_id = ? AND status = 'active'
          LIMIT 1`,
        [customerId, input.programId]
      );

      let cardId: string;
      // Declared out here, not inside the else, because BOTH paths need it:
      // a returning customer gets the Apple button too.
      let cardQrToken: string;
      if (existingCards.length > 0) {
        cardId = existingCards[0].id;
        cardQrToken = existingCards[0].qr_token;
        await conn.commit();
      } else {
        cardId = randomUUID();
        const qrToken = randomBytes(32).toString("hex");
        cardQrToken = qrToken;
        const initialState =
          programs[0].program_type === "points"
            ? {
                type: "points" as const,
                points_current: 0,
                total_lifetime: 0,
                rewards_redeemed: 0,
                total_expired: 0,
              }
            : {
                type: "stamp" as const,
                stamps_current: 0,
                total_lifetime: 0,
                rewards_redeemed: 0,
              };
        await conn.execute<ResultSetHeader>(
          `INSERT INTO loyalty_cards
             (id, merchant_id, customer_id, program_id, card_state, qr_token, status)
           VALUES (?, ?, ?, ?, ?, ?, 'active')`,
          [
            cardId,
            merchantId,
            customerId,
            input.programId,
            JSON.stringify(initialState),
            qrToken,
          ]
        );
        await conn.execute<ResultSetHeader>(
          `INSERT INTO card_events (merchant_id, card_id, event_type, delta_json, note)
           VALUES (?, ?, 'signup', ?, NULL)`,
          [merchantId, cardId, JSON.stringify({ via: "public_qr_signup" })]
        );
        await conn.commit();

        // Wallet sync + welcome notification (best-effort, outside tx).
        await syncCardToWallet(cardId, merchantId, "signup");
      }

      const token = await buildSaveJwt(cardId);
      const walletSaveUrl = token ? saveUrl(token) : null;

      return res.status(isExistingCustomer ? 200 : 201).json({
        walletSaveUrl,
        // Day 31. Without this the success screen cannot link to the Apple
        // pass, which is why iPhone customers saw a Google Wallet button and
        // nothing else from the day this flow shipped.
        qrToken: cardQrToken,
        existing: existingCards.length > 0,
      });
    } catch (err) {
      await conn.rollback();
      throw err;
    } finally {
      conn.release();
    }
  }
);

// GET /v1/public/c/:qrToken — customer's own card view. No auth: the qr_token
// itself is the access credential (32 bytes of crypto-random hex). Returns
// sanitised data only — no events, no other customers, no merchant secrets.
interface CardViewRow extends RowDataPacket {
  card_id: string;
  qr_token: string;
  card_state: unknown;
  google_wallet_object_id: string | null;
  status: "active" | "blocked" | "expired";
  business_name: string;
  brand_color: string | null;
  customer_name: string | null;
  program_name: string;
  program_type: "stamp" | "points";
  reward_text: string;
  program_config: unknown;
  // Must stay in sync with the SELECT below — RowDataPacket's index signature
  // means a column used here but never selected reads as `any` and
  // type-checks cleanly. That is how ".../c/undefined/apple-pass" shipped.
  google_place_id: string | null;
  google_reviews_enabled: number;
  last_redeemed_at: Date | null;
  merchant_id: string;
}

publicRouter.get(
  "/c/:qrToken",
  async (req: Request, res: Response<PublicCardView>) => {
    const qrToken = req.params.qrToken;
    if (!/^[0-9a-f]{64}$/i.test(qrToken)) {
      throw ApiError.notFound("card not found");
    }
    const [rows] = await pool.execute<CardViewRow[]>(
      `SELECT c.id AS card_id, c.qr_token, c.card_state,
              c.google_wallet_object_id, c.status, c.merchant_id,
              m.business_name, m.brand_color,
              m.google_place_id, m.google_reviews_enabled,
              cu.name AS customer_name,
              p.name AS program_name, p.program_type,
              p.reward_text, p.config_json AS program_config,
              (SELECT MAX(e.created_at) FROM card_events e
                WHERE e.card_id = c.id AND e.event_type = 'redeem') AS last_redeemed_at
         FROM loyalty_cards c
         JOIN merchants m ON m.id = c.merchant_id
         JOIN customers cu ON cu.id = c.customer_id
         JOIN loyalty_programs p ON p.id = c.program_id
        WHERE c.qr_token = ? LIMIT 1`,
      [qrToken]
    );
    if (rows.length === 0) throw ApiError.notFound("card not found");
    const row = rows[0];
    const cfgRaw =
      typeof row.program_config === "string"
        ? (JSON.parse(row.program_config) as Record<string, unknown>)
        : (row.program_config as Record<string, unknown>);

    let currentValue: number;
    let targetValue: number;
    let unitLabel: "stamps" | "points";
    let rewardsRedeemed: number;
    if (row.program_type === "points") {
      const state =
        typeof row.card_state === "string"
          ? (JSON.parse(row.card_state) as PointsCardState)
          : (row.card_state as PointsCardState);
      currentValue = state.points_current;
      targetValue = Number(cfgRaw.points_for_reward ?? 0);
      unitLabel = "points";
      rewardsRedeemed = state.rewards_redeemed;
    } else {
      const state =
        typeof row.card_state === "string"
          ? (JSON.parse(row.card_state) as StampCardState)
          : (row.card_state as StampCardState);
      currentValue = state.stamps_current;
      targetValue = Number(cfgRaw.stamps_required ?? 0);
      unitLabel = "stamps";
      rewardsRedeemed = state.rewards_redeemed;
    }

    // Issue a fresh save URL only if the wallet object exists ON THE CURRENT
    // ISSUER. A stored id from a previous issuer is still non-null but no
    // longer resolves, so a plain truthiness check would hand a customer an
    // "Add to Google Wallet" button that opens to nothing. The object is
    // recreated on the card's next stamp, and the button reappears then.
    let walletSaveUrl: string | null = null;
    if (objectOnCurrentIssuer(row.google_wallet_object_id)) {
      const token = await buildSaveJwt(row.card_id);
      if (token) walletSaveUrl = saveUrl(token);
    }

    return res.json({
      businessName: row.business_name,
      brandColor: row.brand_color,
      customerName: row.customer_name,
      programName: row.program_name,
      programType: row.program_type,
      rewardText: row.reward_text,
      currentValue,
      targetValue,
      unitLabel,
      // Legacy aliases kept populated for any pre-Day-14 callers.
      stampsCurrent: currentValue,
      stampsRequired: targetValue,
      rewardsRedeemed,
      status: row.status,
      walletSaveUrl,
      // Whatever the merchant saved in the card builder. Parsed leniently:
      // a malformed design must not break a customer's card page, so an
      // invalid blob degrades to null and the renderer uses its defaults.
      design: CardDesignInput.safeParse(cfgRaw.design ?? {}).data ?? null,
      // The café's own stamp image, drawn only if the design says so.
      stampImageUrl: await loadStampImageUrl(row.merchant_id),
      logoUrl: await loadLogoUrl(row.merchant_id),
      bannerUrl: await loadBannerUrl(row.merchant_id),
      // The api decides whether the review prompt shows, not the page. Three
      // conditions, all required: the café switched it on, the stored link
      // still passes the host allow-list, and this customer redeemed
      // something recently. Re-deriving that rule in the UI would let the two
      // drift and the prompt appear when it should not.
      reviewUrl: showReviewPrompt(row) ? row.google_place_id : null,
      lastRedeemedAt: row.last_redeemed_at
        ? new Date(row.last_redeemed_at).toISOString()
        : null,
    });
  }
);

/**
 * GET /v1/public/c/:qrToken/review — record the tap, then send them to Google.
 *
 * ⚠️ Tapping earns the customer NOTHING, and must not. Google's Fake
 * Engagement policy prohibits incentivising reviews, names loyalty points, and
 * penalises the CAFÉ'S listing. The event exists only so the merchant can tell
 * whether the prompt works at all — Google never reports which reviews came
 * from us.
 *
 * Public and unauthenticated, like every other `/c/:qrToken` route: the token
 * is the credential.
 */
publicRouter.get("/c/:qrToken/review", async (req: Request, res: Response) => {
  const qrToken = req.params.qrToken;
  if (!/^[0-9a-f]{64}$/i.test(qrToken)) throw ApiError.notFound("card not found");

  const [rows] = await pool.execute<CardViewRow[]>(
    `SELECT c.id AS card_id, c.merchant_id,
            m.google_place_id, m.google_reviews_enabled
       FROM loyalty_cards c
       JOIN merchants m ON m.id = c.merchant_id
      WHERE c.qr_token = ? LIMIT 1`,
    [qrToken]
  );
  if (rows.length === 0) throw ApiError.notFound("card not found");
  const row = rows[0];

  // Validated again at serve time rather than trusted from the column: the row
  // could predate a tightening of the allow-list, and the cost of being wrong
  // is redirecting a café's own customer somewhere else under its name.
  if (!row.google_reviews_enabled || !isPublishableReviewUrl(row.google_place_id)) {
    throw ApiError.notFound("not available");
  }

  // Best-effort: a failed write must not cost the customer the redirect they
  // asked for. `review_click` is deliberately absent from TXN_TYPES, so this
  // never counts as café activity.
  try {
    await pool.execute(
      `INSERT INTO card_events (merchant_id, card_id, event_type, delta_json, note)
       VALUES (?, ?, 'review_click', NULL, 'Tapped through to leave a Google review')`,
      [(row as unknown as { merchant_id: string }).merchant_id, row.card_id]
    );
  } catch (err) {
    logger.warn({ err, cardId: row.card_id }, "could not record review click");
  }

  return res.redirect(302, row.google_place_id!);
});

/**
 * Whether to show the review prompt on a customer's card.
 *
 * Pure and named so the rule lives in one place. The window means the ask
 * follows each reward rather than becoming permanent furniture on the card.
 *
 * ⚠️ Note what is NOT a condition: how the customer feels about the café.
 * Filtering by sentiment is "review gating" and is banned by Google
 * separately from the incentive rule. Everyone who redeemed gets asked.
 */
function showReviewPrompt(row: CardViewRow): boolean {
  if (!row.google_reviews_enabled) return false;
  if (!isPublishableReviewUrl(row.google_place_id)) return false;
  if (!row.last_redeemed_at) return false;
  const days = (Date.now() - new Date(row.last_redeemed_at).getTime()) / 86_400_000;
  return days <= REVIEW_PROMPT_WINDOW_DAYS;
}

// GET /v1/public/m/:merchantId/logo.png — the merchant's uploaded logo.
//
// Public because it has to be: Google fetches programLogo server-side when the
// LoyaltyClass is written, and Apple pulls pass assets the same way. Neither
// can present a session. The merchant id is not a secret — it already appears
// in every class and object id.
//
// ?v= is ignored here. It carries the content hash so the URL changes when the
// image does, which is the only way Google will refetch a logo it has already
// cached. Same mechanism as the wallet hero.
interface LogoRow extends RowDataPacket {
  content_type: string;
  bytes: Buffer;
}

publicRouter.get("/m/:merchantId/logo.png", async (req: Request, res: Response) => {
  const merchantId = req.params.merchantId;
  if (!/^[0-9a-f-]{36}$/i.test(merchantId)) throw ApiError.notFound("not found");

  const [rows] = await pool.execute<LogoRow[]>(
    "SELECT content_type, bytes FROM merchant_assets WHERE merchant_id = ? AND kind = 'logo' LIMIT 1",
    [merchantId]
  );
  if (rows.length === 0) throw ApiError.notFound("not found");

  res.setHeader("Content-Type", rows[0].content_type);
  // Immutable: the ?v= hash changes whenever the bytes do, so a given URL
  // genuinely never serves different content.
  res.setHeader("Cache-Control", "public, max-age=31536000, immutable");
  return res.send(rows[0].bytes);
});

// GET /v1/public/m/:merchantId/banner — the café's banner photo, for the
// dashboard's live card preview. Public for the same reason as logo.png, and
// cached the same way: ?v= is the content hash, so a URL never changes content.
interface BannerRow extends RowDataPacket {
  content_type: string;
  bytes: Buffer;
}

// GET /v1/public/m/:merchantId/stamp — the café's own stamp image, the same
// way. Kinds are fixed in the route path, never taken from the request.
for (const kind of ["banner", "stamp"] as const) {
  publicRouter.get(`/m/:merchantId/${kind}`, async (req: Request, res: Response) => {
    const merchantId = req.params.merchantId;
    if (!/^[0-9a-f-]{36}$/i.test(merchantId)) throw ApiError.notFound("not found");

    const [rows] = await pool.execute<BannerRow[]>(
      "SELECT content_type, bytes FROM merchant_assets WHERE merchant_id = ? AND kind = ? LIMIT 1",
      [merchantId, kind]
    );
    if (rows.length === 0) throw ApiError.notFound("not found");

    res.setHeader("Content-Type", rows[0].content_type);
    res.setHeader("Cache-Control", "public, max-age=31536000, immutable");
    return res.send(rows[0].bytes);
  });
}

// GET /v1/public/c/:qrToken/hero.png — the stamp grid as a PNG, for Google
// Wallet's heroImage.
//
// Apple takes the artwork embedded in the .pkpass bundle. Google does not: the
// LoyaltyObject carries a URI and Google fetches it server-side, so the image
// has to be reachable publicly. Same access model as the rest of /c/:qrToken —
// the 64-char qr_token is the credential.
//
// The ?v= parameter is ignored here on purpose. It exists so the URI changes
// whenever the picture does, because Google caches hero images by URI and will
// not refetch one it has already seen. Rendering is driven by the card's
// current state either way, so the token only needs to vary, not to be read.
interface HeroCardRow extends RowDataPacket {
  card_state: unknown;
  status: "active" | "blocked" | "expired";
  program_type: "stamp" | "points";
  program_config: unknown;
  merchant_id: string;
  design: unknown;
}

publicRouter.get("/c/:qrToken/hero.png", async (req: Request, res: Response) => {
  const qrToken = req.params.qrToken;
  if (!/^[0-9a-f]{64}$/i.test(qrToken)) {
    throw ApiError.notFound("card not found");
  }

  const [rows] = await pool.execute<HeroCardRow[]>(
    `SELECT c.card_state, c.status, p.program_type, p.config_json AS program_config,
            p.merchant_id,
            JSON_EXTRACT(p.config_json, '$.design') AS design
       FROM loyalty_cards c
       JOIN loyalty_programs p ON p.id = c.program_id
      WHERE c.qr_token = ? LIMIT 1`,
    [qrToken]
  );
  if (rows.length === 0) throw ApiError.notFound("card not found");
  const row = rows[0];

  // Stamp programs only, mirroring the Apple strip. A grid of 420/1000 would
  // be nonsense, and the upper bound stops a mis-configured 500-stamp program
  // emitting a wall of badges.
  if (row.program_type !== "stamp") throw ApiError.notFound("no artwork for this card");

  const state = parseJson<{ type?: string; stamps_current?: number }>(row.card_state);
  const cfg = parseJson<{ stamps_required?: number }>(row.program_config);
  const total = cfg.stamps_required ?? 0;
  const current = state.stamps_current ?? 0;
  if (total <= 0 || total > 30) throw ApiError.notFound("no artwork for this card");

  const design = parseJson<Partial<CardDesign> | null>(row.design);
  const png = buildHeroPng(design, current, total, await loadCardArt(row.merchant_id));
  if (!png) throw ApiError.notFound("artwork unavailable");

  res.setHeader("Content-Type", "image/png");
  // Immutable: the ?v= token changes whenever the image does, so any given URL
  // genuinely never changes content. Lets Google and any CDN cache hard.
  res.setHeader("Cache-Control", "public, max-age=31536000, immutable");
  return res.send(png);
});

// GET /v1/public/c/:qrToken/apple-pass — returns a signed .pkpass for iOS
// Wallet. Same access model as /v1/public/c/:qrToken (the 64-char qr_token
// is the credential). iOS Safari opening this URL prompts to save the pass.
interface AppleCardRow extends RowDataPacket {
  card_id: string;
  qr_token: string;
  apple_auth_token: string | null;
  card_state: unknown;
  status: "active" | "blocked" | "expired";
  merchant_id: string;
  business_name: string;
  brand_color: string | null;
  customer_name: string | null;
  program_id: string;
  program_name: string;
  program_type: "stamp" | "points";
  reward_text: string;
  program_config: unknown;
}

publicRouter.get("/c/:qrToken/apple-pass", async (req: Request, res: Response) => {
  const qrToken = req.params.qrToken;
  if (!/^[0-9a-f]{64}$/i.test(qrToken)) {
    throw ApiError.notFound("card not found");
  }

  const [rows] = await pool.execute<AppleCardRow[]>(
    `SELECT c.id AS card_id, c.qr_token, c.apple_auth_token, c.card_state, c.status,
            m.id AS merchant_id, m.business_name, m.brand_color,
            cu.name AS customer_name,
            p.id AS program_id, p.name AS program_name, p.program_type,
            p.reward_text, p.config_json AS program_config
       FROM loyalty_cards c
       JOIN merchants m ON m.id = c.merchant_id
       JOIN customers cu ON cu.id = c.customer_id
       JOIN loyalty_programs p ON p.id = c.program_id
      WHERE c.qr_token = ? LIMIT 1`,
    [qrToken]
  );
  if (rows.length === 0) throw ApiError.notFound("card not found");
  const row = rows[0];
  if (row.status !== "active") {
    throw ApiError.badRequest("card is not active");
  }

  // Lazy-generate per-card Apple Wallet auth token. Stable across downloads
  // (a re-add of the same pass must keep the same authenticationToken or
  // Wallet's web-service calls won't match).
  let appleAuthToken = row.apple_auth_token;
  if (!appleAuthToken) {
    appleAuthToken = randomBytes(32).toString("hex");
    await pool.execute(
      "UPDATE loyalty_cards SET apple_auth_token = ? WHERE id = ?",
      [appleAuthToken, row.card_id]
    );
  }

  const cfgRaw =
    typeof row.program_config === "string"
      ? (JSON.parse(row.program_config) as Record<string, unknown>)
      : (row.program_config as Record<string, unknown>);

  let programForApple: AppleProgramForWallet;
  let cardForApple: AppleCardForWallet;
  if (row.program_type === "points") {
    const state =
      typeof row.card_state === "string"
        ? (JSON.parse(row.card_state) as PointsCardState)
        : (row.card_state as PointsCardState);
    programForApple = {
      programType: "points",
      id: row.program_id,
      name: row.program_name,
      rewardText: row.reward_text,
      pointsForReward: Number(cfgRaw.points_for_reward ?? 0),
      design: CardDesignInput.safeParse(cfgRaw.design ?? {}).data ?? null,
    };
    cardForApple = {
      id: row.card_id,
      qrToken: row.qr_token,
      state,
      customerName: row.customer_name,
    };
  } else {
    const state =
      typeof row.card_state === "string"
        ? (JSON.parse(row.card_state) as StampCardState)
        : (row.card_state as StampCardState);
    programForApple = {
      programType: "stamp",
      id: row.program_id,
      name: row.program_name,
      rewardText: row.reward_text,
      stampsRequired: Number(cfgRaw.stamps_required ?? 0),
      design: CardDesignInput.safeParse(cfgRaw.design ?? {}).data ?? null,
    };
    cardForApple = {
      id: row.card_id,
      qrToken: row.qr_token,
      state,
      customerName: row.customer_name,
    };
  }

  // Lazy import — avoids loading passkit-generator at module-init time when
  // the api is doing other unrelated work (and keeps the cold-start lean).
  const { buildPkPass } = await import("../wallet-apple/pass-builder.js");
  const pkPassBuffer = await buildPkPass(
    {
      id: row.merchant_id,
      businessName: row.business_name,
      brandColor: row.brand_color,
      // Shared loader, not an inline query — the other buildPkPass call site
      // in routes/apple-wallet.ts must assemble this identically.
      locations: await loadMerchantLocations(row.merchant_id),
    },
    programForApple,
    cardForApple,
    // iOS Wallet rejects any pass whose webServiceURL isn't HTTPS — and the
    // device must be able to reach the host. localhost / plain HTTP would
    // make Safari refuse to open the pass entirely. So we only opt-in to
    // live updates when BASE_URL_API is HTTPS; otherwise emit a static
    // pass (Day 11 behavior) and the customer still gets a working pass,
    // just without auto-refresh.
    env.BASE_URL_API.startsWith("https://")
      ? {
          webServiceURL: `${env.BASE_URL_API.replace(/\/$/, "")}/v1/apple-wallet`,
          authenticationToken: appleAuthToken,
        }
      : undefined
  );

  if (!pkPassBuffer) {
    throw new ApiError(
      503,
      "apple_wallet_unavailable",
      "Apple Wallet is not configured on this server"
    );
  }

  res.setHeader("Content-Type", "application/vnd.apple.pkpass");
  res.setHeader(
    "Content-Disposition",
    `attachment; filename="onusclub-${row.card_id}.pkpass"`
  );
  // Disable cache so an updated pass isn't served stale by the customer's
  // browser if they re-tap the link after a stamp.
  res.setHeader("Cache-Control", "no-store");
  res.send(pkPassBuffer);
});
