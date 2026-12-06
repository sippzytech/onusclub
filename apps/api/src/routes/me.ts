import { Router, type Request, type Response } from "express";
import type { ResultSetHeader, RowDataPacket } from "mysql2";
import {
  BusinessProfileInput,
  type BusinessProfileResult,
  cardStyleDesign,
  MerchantBrandingInput,
  MerchantPreferencesInput,
  type Merchant,
  type MerchantPreferences,
  type SessionUser,
  type MerchantBranding as MerchantBrandingResponse,
  type TrialStatus,
  type EmailHealth,
  MerchantReviewInput,
  parseReviewLink,
  isPublishableReviewUrl,
  type MerchantReviewSettings,
} from "@onusclub/shared";
import { pool } from "../db/pool.js";
import { authContext, requireAuth } from "../auth/middleware.js";
import { aiConfigured } from "../ai/client.js";
import { ApiError } from "../errors.js";
import { env } from "../config.js";
import { inspectImage } from "../merchants/image.js";
import { loadLogoUrl } from "../merchants/logo.js";
import { loadBannerUrl, loadStampImageUrl } from "../merchants/banner.js";
import { isPlatformAdmin } from "../admin/authorize.js";
import { loadEmailHealth } from "../email/health.js";
import { sendWelcomeEmail } from "../email/welcome.js";
import { generateUniqueSlug } from "../auth/slug.js";
import { asStampIcon, restyleAllPrograms } from "../merchants/card-style.js";

export const meRouter: Router = Router();

interface StaffUserRow extends RowDataPacket {
  id: string;
  merchant_id: string;
  email: string;
  name: string | null;
  role: "owner" | "staff";
}

interface MerchantRow extends RowDataPacket {
  id: string;
  business_name: string;
  owner_email: string;
  country: string;
  status: "active" | "suspended" | "trial";
  public_slug: string | null;
  google_place_id: string | null;
  google_reviews_enabled: number;
  is_premium: number;
  crons_enabled: number;
  trial_ends_at: Date | null;
  brand_color: string | null;
  stamp_icon: string | null;
  business_type: string | null;
}

/**
 * Derive trial state from the stored expiry. Nothing about "how long is left"
 * is persisted, so it cannot drift out of step with the date it came from.
 *
 * daysLeft floors, so the final day reads 0 and the banner can say "ends
 * today" rather than overstating it as "1 day left". Ceil would never produce
 * 0 for a live trial, leaving that state unreachable. Expired is strictly
 * "the timestamp is in the past".
 */
export function deriveTrial(endsAt: Date | null): TrialStatus {
  if (!endsAt) return { endsAt: null, daysLeft: null, expired: false };
  const ms = endsAt.getTime() - Date.now();
  return {
    endsAt: endsAt.toISOString(),
    daysLeft: Math.max(0, Math.floor(ms / 86_400_000)),
    expired: ms <= 0,
  };
}

export interface MeResponse {
  trial: TrialStatus;
  user: SessionUser;
  merchant: Merchant;
  publicSlug: string;
  preferences: MerchantPreferences;
  /**
   * Whether to show the platform-admin link in the dashboard. Advisory UI
   * only — the gate is `requirePlatformAdmin` on the /v1/admin mount, and
   * nothing trusts this flag for access. False for every café, always.
   */
  isPlatformAdmin: boolean;
  /**
   * Whether this deployment has an Anthropic key, so the dashboard can hide
   * the "Draft with AI" button rather than offer one that always 503s.
   *
   * A sibling of isPlatformAdmin and advisory in the same way — a tampered
   * value makes the button appear, and the endpoint still refuses. Not part of
   * `preferences`, deliberately: those are per-merchant toggles stored on the
   * merchants row, and this is a property of the box the api is running on.
   */
  aiDraftingAvailable: boolean;
}

meRouter.get("/", requireAuth, async (req: Request, res: Response<MeResponse>) => {
  const ctx = authContext(req);

  const [userRows] = await pool.execute<StaffUserRow[]>(
    "SELECT id, merchant_id, email, name, role FROM staff_users WHERE id = ? LIMIT 1",
    [ctx.userId]
  );
  if (userRows.length === 0) throw ApiError.unauthorized("user not found");
  const u = userRows[0];

  const [merchantRows] = await pool.execute<MerchantRow[]>(
    `SELECT id, business_name, owner_email, country, status, public_slug,
            is_premium, crons_enabled, trial_ends_at
       FROM merchants WHERE id = ? LIMIT 1`,
    [ctx.merchantId]
  );
  if (merchantRows.length === 0) throw ApiError.unauthorized("merchant not found");
  const m = merchantRows[0];

  return res.json({
    user: {
      id: u.id,
      email: u.email,
      name: u.name,
      role: u.role,
      merchantId: u.merchant_id,
    },
    merchant: {
      id: m.id,
      businessName: m.business_name,
      ownerEmail: m.owner_email,
      country: m.country,
      status: m.status,
    },
    publicSlug: m.public_slug ?? "",
    preferences: {
      isPremium: Boolean(m.is_premium),
      cronsEnabled: Boolean(m.crons_enabled),
    },
    trial: deriveTrial(m.trial_ends_at),
    isPlatformAdmin: await isPlatformAdmin(ctx.userId),
    aiDraftingAvailable: aiConfigured(),
  });
});

// PATCH /v1/me/preferences — toggles is_premium (fake unlock for now) and the
// crons_enabled kill switch. Owner-scoped.
meRouter.patch(
  "/preferences",
  requireAuth,
  async (req: Request, res: Response<MerchantPreferences>) => {
    const ctx = authContext(req);
    const input = MerchantPreferencesInput.parse(req.body);

    const sets: string[] = [];
    const params: (boolean | string)[] = [];
    if (input.isPremium !== undefined) {
      sets.push("is_premium = ?");
      params.push(input.isPremium);
    }
    if (input.cronsEnabled !== undefined) {
      sets.push("crons_enabled = ?");
      params.push(input.cronsEnabled);
    }
    if (sets.length === 0) {
      throw ApiError.badRequest("no fields to update");
    }
    params.push(ctx.merchantId);
    await pool.execute<ResultSetHeader>(
      `UPDATE merchants SET ${sets.join(", ")} WHERE id = ?`,
      params
    );

    const [rows] = await pool.execute<MerchantRow[]>(
      "SELECT is_premium, crons_enabled FROM merchants WHERE id = ? LIMIT 1",
      [ctx.merchantId]
    );
    const m = rows[0];
    return res.json({
      isPremium: Boolean(m.is_premium),
      cronsEnabled: Boolean(m.crons_enabled),
    });
  }
);

/**
 * GET /v1/me/email-health
 *
 * Whether this café's email is actually arriving. Until Day 25 a failed send
 * existed only as a log line on the VPS, so a café asking "did my customer get
 * their card?" had no answer short of us grepping containers.
 */
meRouter.get("/email-health", requireAuth, async (req: Request, res: Response<EmailHealth>) => {
  const ctx = authContext(req);
  return res.json(await loadEmailHealth(ctx.merchantId));
});

// ---------------------------------------------------------------------------
// Google reviews — the ask, never a reward.
//
// `merchants.google_place_id` and `google_reviews_enabled` have been columns
// since migration 001 with no read or write path anywhere, while CLAUDE.md
// listed "Google reviews integration loop" as something we win on. This is
// that path.
//
// ⚠️ Nothing here gives a customer anything for leaving a review, and nothing
// may. Google's Fake Engagement policy prohibits incentivising reviews —
// naming loyalty points — and the penalty lands on the café's own listing.
// See packages/shared/src/reviews.ts.
// ---------------------------------------------------------------------------

interface ClickCountRow extends RowDataPacket {
  n: number;
}

async function reviewSettingsFor(merchantId: string): Promise<MerchantReviewSettings> {
  const [rows] = await pool.execute<MerchantRow[]>(
    "SELECT google_place_id, google_reviews_enabled FROM merchants WHERE id = ? LIMIT 1",
    [merchantId]
  );
  const stored = rows[0]?.google_place_id ?? null;

  const [clicks] = await pool.execute<ClickCountRow[]>(
    `SELECT COUNT(*) AS n FROM card_events
      WHERE merchant_id = ? AND event_type = 'review_click'
        AND created_at >= NOW() - INTERVAL 30 DAY`,
    [merchantId]
  );

  return {
    enabled: Boolean(rows[0]?.google_reviews_enabled),
    // Re-checked rather than echoed: a row could predate a tightening of the
    // host rules, and this value is rendered as a link to the café's own
    // customers.
    reviewUrl: isPublishableReviewUrl(stored) ? stored : null,
    clicksLast30Days: Number(clicks[0]?.n ?? 0),
  };
}

meRouter.get(
  "/reviews",
  requireAuth,
  async (req: Request, res: Response<MerchantReviewSettings>) => {
    const ctx = authContext(req);
    return res.json(await reviewSettingsFor(ctx.merchantId));
  }
);

meRouter.patch(
  "/reviews",
  requireAuth,
  async (req: Request, res: Response<MerchantReviewSettings>) => {
    const ctx = authContext(req);
    const input = MerchantReviewInput.parse(req.body);

    if (input.reviewLink !== undefined) {
      if (input.reviewLink === null || input.reviewLink === "") {
        // Clearing the link also switches the prompt off. Leaving it enabled
        // with nothing to point at would render a dead prompt to customers.
        await pool.execute(
          "UPDATE merchants SET google_place_id = NULL, google_reviews_enabled = FALSE WHERE id = ?",
          [ctx.merchantId]
        );
      } else {
        const parsed = parseReviewLink(input.reviewLink);
        if (!parsed.ok) throw ApiError.badRequest(parsed.reason);
        await pool.execute("UPDATE merchants SET google_place_id = ? WHERE id = ?", [
          parsed.url,
          ctx.merchantId,
        ]);
      }
    }

    if (input.enabled !== undefined) {
      if (input.enabled) {
        // Cannot enable without somewhere to send people.
        const current = await reviewSettingsFor(ctx.merchantId);
        if (!current.reviewUrl) {
          throw ApiError.badRequest("Add your Google review link before switching this on.");
        }
      }
      await pool.execute("UPDATE merchants SET google_reviews_enabled = ? WHERE id = ?", [
        input.enabled,
        ctx.merchantId,
      ]);
    }

    return res.json(await reviewSettingsFor(ctx.merchantId));
  }
);

// ---------------------------------------------------------------------------
// Merchant branding: logo + brand colour.
//
// Until now `merchants.brand_color`, `logo_url` and `hero_url` existed in the
// schema with no write path anywhere — brand_color sat permanently at its
// migration default of '#000000' while feeding the middle tier of every card
// and pass colour, and every Google Wallet pass showed the OnUsClub badge as
// the merchant's own logo. This is that write path.
// ---------------------------------------------------------------------------

meRouter.get(
  "/branding",
  requireAuth,
  async (req: Request, res: Response<MerchantBrandingResponse>) => {
    const ctx = authContext(req);
    const [rows] = await pool.execute<MerchantRow[]>(
      "SELECT brand_color, stamp_icon, business_type FROM merchants WHERE id = ? LIMIT 1",
      [ctx.merchantId]
    );
    return res.json({
      brandColor: rows[0]?.brand_color ?? null,
      stampIcon: asStampIcon(rows[0]?.stamp_icon),
      businessType: rows[0]?.business_type ?? null,
      // Derived from merchant_assets.version on every read, never stored —
      // see merchants/logo.ts for the staleness bug that caused.
      logoUrl: await loadLogoUrl(ctx.merchantId),
      bannerUrl: await loadBannerUrl(ctx.merchantId),
      stampImageUrl: await loadStampImageUrl(ctx.merchantId),
    });
  }
);

meRouter.patch(
  "/branding",
  requireAuth,
  async (req: Request, res: Response<MerchantBrandingResponse>) => {
    const ctx = authContext(req);
    const input = MerchantBrandingInput.parse(req.body);

    if (input.logoBase64 !== undefined) {
      if (input.logoBase64 === null) {
        // Deleting the asset row IS the removal. There is no second place
        // recording that a logo exists, so the two cannot disagree.
        await pool.execute("DELETE FROM merchant_assets WHERE merchant_id = ? AND kind = 'logo'", [
          ctx.merchantId,
        ]);
      } else {
        const buf = Buffer.from(input.logoBase64, "base64");
        // Inspected from the file's own header, not the browser's claim about
        // it: a mislabelled file would be handed to Google and Apple as
        // something it is not.
        const checked = inspectImage(buf);
        if (!checked.ok) throw ApiError.badRequest(checked.reason);

        await pool.execute<ResultSetHeader>(
          `INSERT INTO merchant_assets (merchant_id, kind, content_type, bytes, version)
           VALUES (?, 'logo', ?, ?, ?)
           ON DUPLICATE KEY UPDATE content_type = VALUES(content_type),
                                   bytes = VALUES(bytes),
                                   version = VALUES(version)`,
          [ctx.merchantId, checked.info.contentType, buf, checked.version]
        );
      }
    }

    if (input.bannerBase64 !== undefined) {
      if (input.bannerBase64 === null) {
        await pool.execute("DELETE FROM merchant_assets WHERE merchant_id = ? AND kind = 'banner'", [
          ctx.merchantId,
        ]);
      } else {
        const buf = Buffer.from(input.bannerBase64, "base64");
        // Same checks as the logo, from the file's own header. The banner is
        // drawn into wallet artwork, so it gets no more trust than the logo.
        const checked = inspectImage(buf);
        if (!checked.ok) throw ApiError.badRequest(checked.reason);
        await pool.execute<ResultSetHeader>(
          `INSERT INTO merchant_assets (merchant_id, kind, content_type, bytes, version)
           VALUES (?, 'banner', ?, ?, ?)
           ON DUPLICATE KEY UPDATE content_type = VALUES(content_type),
                                   bytes = VALUES(bytes),
                                   version = VALUES(version)`,
          [ctx.merchantId, checked.info.contentType, buf, checked.version]
        );
      }
    }

    if (input.stampImageBase64 !== undefined) {
      if (input.stampImageBase64 === null) {
        await pool.execute("DELETE FROM merchant_assets WHERE merchant_id = ? AND kind = 'stamp'", [
          ctx.merchantId,
        ]);
      } else {
        // The café's own stamp, drawn inside every badge. Same checks as the
        // logo: it ends up in wallet artwork too.
        const buf = Buffer.from(input.stampImageBase64, "base64");
        const checked = inspectImage(buf);
        if (!checked.ok) throw ApiError.badRequest(checked.reason);
        await pool.execute<ResultSetHeader>(
          `INSERT INTO merchant_assets (merchant_id, kind, content_type, bytes, version)
           VALUES (?, 'stamp', ?, ?, ?)
           ON DUPLICATE KEY UPDATE content_type = VALUES(content_type),
                                   bytes = VALUES(bytes),
                                   version = VALUES(version)`,
          [ctx.merchantId, checked.info.contentType, buf, checked.version]
        );
      }
    }

    if (input.brandColor !== undefined) {
      await pool.execute("UPDATE merchants SET brand_color = ? WHERE id = ?", [
        input.brandColor,
        ctx.merchantId,
      ]);
    }

    const [rows] = await pool.execute<MerchantRow[]>(
      "SELECT brand_color, stamp_icon, business_type FROM merchants WHERE id = ? LIMIT 1",
      [ctx.merchantId]
    );
    return res.json({
      brandColor: rows[0]?.brand_color ?? null,
      stampIcon: asStampIcon(rows[0]?.stamp_icon),
      businessType: rows[0]?.business_type ?? null,
      logoUrl: await loadLogoUrl(ctx.merchantId),
      bannerUrl: await loadBannerUrl(ctx.merchantId),
      stampImageUrl: await loadStampImageUrl(ctx.merchantId),
    });
  }
);

/**
 * Setup's first screen: name the business, pick its type, and (for password
 * accounts) give the owner's name.
 *
 * The public signup link is created HERE, the first time a name is set, and
 * never again: once a QR code is printed the link must not move, so a later
 * rename keeps the slug. That is also when the welcome email goes out, because
 * its whole point is that link.
 *
 * Owner only: staff can sign in and stamp, but not rename the café.
 */
interface BusinessRow extends RowDataPacket {
  business_name: string;
  public_slug: string | null;
  owner_email: string;
}
interface StaffNameRow extends RowDataPacket {
  name: string | null;
  google_sub: string | null;
}

meRouter.put(
  "/business",
  requireAuth,
  async (req: Request, res: Response<BusinessProfileResult>) => {
    const ctx = authContext(req);
    if (ctx.role !== "owner") throw ApiError.unauthorized("only the owner can change the business details");
    const input = BusinessProfileInput.parse(req.body);

    const [staff] = await pool.execute<StaffNameRow[]>(
      "SELECT name, google_sub FROM staff_users WHERE id = ? AND merchant_id = ? LIMIT 1",
      [ctx.userId, ctx.merchantId]
    );
    const me = staff[0];
    if (!me) throw ApiError.unauthorized();
    // A Google account's name is Google's; a password account must have one.
    const ownerName = me.google_sub ? null : input.ownerName ?? null;
    if (!me.google_sub && !ownerName && !me.name) {
      throw ApiError.badRequest("please add your name");
    }

    const conn = await pool.getConnection();
    let created: { slug: string; email: string } | null = null;
    let slug: string;
    try {
      await conn.beginTransaction();
      // Locked so two quick saves cannot both see "no slug" and mint two.
      const [rows] = await conn.execute<BusinessRow[]>(
        "SELECT business_name, public_slug, owner_email FROM merchants WHERE id = ? FOR UPDATE",
        [ctx.merchantId]
      );
      const m = rows[0];
      if (!m) throw ApiError.notFound("merchant not found");

      slug = m.public_slug ?? (await generateUniqueSlug(input.businessName));
      if (!m.public_slug) created = { slug, email: m.owner_email };

      await conn.execute<ResultSetHeader>(
        "UPDATE merchants SET business_name = ?, business_type = ?, public_slug = ? WHERE id = ?",
        [input.businessName, input.businessType, slug, ctx.merchantId]
      );
      if (ownerName) {
        await conn.execute<ResultSetHeader>(
          "UPDATE staff_users SET name = ? WHERE id = ? AND merchant_id = ?",
          [ownerName, ctx.userId, ctx.merchantId]
        );
      }
      // The card's look, from step 1. Kept on the café (so an offer created
      // later starts with it) and written into every existing offer's design,
      // because step 1 is now the only place a new owner sets it.
      if (input.cardColor && input.stampIcon) {
        await conn.execute<ResultSetHeader>(
          "UPDATE merchants SET brand_color = ?, stamp_icon = ? WHERE id = ?",
          [input.cardColor, input.stampIcon, ctx.merchantId]
        );
        await restyleAllPrograms(conn, ctx.merchantId, cardStyleDesign(input.cardColor, input.stampIcon));
      }
      await conn.commit();
    } catch (err) {
      await conn.rollback();
      throw err;
    } finally {
      conn.release();
    }

    if (created) {
      sendWelcomeEmail({
        merchantId: ctx.merchantId,
        to: created.email,
        name: ownerName ?? me.name,
        businessName: input.businessName,
        publicSlug: created.slug,
        google: Boolean(me.google_sub),
      });
    }

    return res.json({ businessName: input.businessName, businessType: input.businessType, publicSlug: slug });
  }
);
