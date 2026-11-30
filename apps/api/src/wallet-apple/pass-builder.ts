import { readFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { PKPass } from "passkit-generator";
import {
  APPLE_MAX_DISTANCE_METRES,
  DEFAULT_CARD_DESIGN,
  type CardDesign,
} from "@onusclub/shared";
import { appleChangeMessage } from "@onusclub/shared";
import { logger } from "../logger.js";
import { buildStripSet } from "../card-art/raster.js";
import { loadBannerArt } from "../merchants/banner.js";
import { buildPassLogoSet } from "../card-art/pass-logo.js";
import { loadLogoBytes } from "../merchants/logo.js";
import { appleWalletCredentials } from "./client.js";
import type {
  AppleCardForWallet,
  AppleMerchantBranding,
  AppleProgramForWallet,
} from "./state.js";

// Locate the assets/ directory relative to this file. Survives both tsx
// (running .ts from src/) and compiled output (running .js from dist/) —
// same trick we use for the SQL migrations.
const __dirname = dirname(fileURLToPath(import.meta.url));
const ASSETS_DIR = join(__dirname, "assets");

let iconCache: {
  "icon.png": Buffer;
  "icon@2x.png": Buffer;
  "icon@3x.png": Buffer;
} | null = null;

async function loadIcons(): Promise<NonNullable<typeof iconCache>> {
  if (iconCache) return iconCache;
  const [a, b, c] = await Promise.all([
    readFile(join(ASSETS_DIR, "icon.png")),
    readFile(join(ASSETS_DIR, "icon@2x.png")),
    readFile(join(ASSETS_DIR, "icon@3x.png")),
  ]);
  iconCache = { "icon.png": a, "icon@2x.png": b, "icon@3x.png": c };
  return iconCache;
}

function hexToRgb(hex: string): string {
  const h = hex.replace("#", "");
  if (h.length !== 6) return "rgb(17, 17, 17)";
  const r = parseInt(h.slice(0, 2), 16);
  const g = parseInt(h.slice(2, 4), 16);
  const b = parseInt(h.slice(4, 6), 16);
  return `rgb(${r}, ${g}, ${b})`;
}

function memberId(cardId: string): string {
  return cardId.replace(/-/g, "").slice(0, 8).toUpperCase();
}

/**
 * Build a signed .pkpass buffer for a single card. Returns null if Apple
 * Wallet isn't configured on this environment — caller surfaces 503.
 *
 * passkit-generator v3 API:
 *   - Top-level pass.json keys (formatVersion, colors, ids, etc.) go in the
 *     constructor `props` arg
 *   - The pass kind (storeCard / coupon / etc.) is set via `pass.type =`
 *     which initialises empty field arrays
 *   - Fields (headerFields, primaryFields, etc.) are pushed onto array
 *     getters AFTER type is set
 *   - barcodes, locations, etc. have dedicated setter methods
 *
 * If `liveUpdate` is provided, the pass emits a `webServiceURL` +
 * `authenticationToken` so iPhone Wallet will register for push updates and
 * call back when it receives an APNs nudge. Omit it for a "static" pass.
 */
export interface LiveUpdateConfig {
  webServiceURL: string;
  authenticationToken: string;
}

// Compute the type-specific labels + numbers in one place so the field
// pushes below stay short and the two type branches don't drift apart.
interface PassBits {
  headerLabel: string;          // "Stamps" / "Points"
  headerValue: string;          // "4 / 6" / "420 / 1000"
  headerChangeMsg: string;      // notification text on change
  remainingValue: string;       // "2"  / "580"
  remainingChangeMsg: string;
  progressBody: string;
  lifetimeBody: string;
  termsBody: string;
  /** Drives the strip artwork. */
  current: number;
  total: number;
}

function renderBits(
  program: AppleProgramForWallet,
  card: AppleCardForWallet,
  // Needed only for the change messages, which name the café. Passed in
  // rather than read from a wider scope so this stays a pure function of its
  // arguments and `check:messages` can exercise it.
  businessName: string
): PassBits {
  if (program.programType === "points" && card.state.type === "points") {
    const remaining = Math.max(0, program.pointsForReward - card.state.points_current);
    return {
      headerLabel: "Points",
      headerValue: `${card.state.points_current} / ${program.pointsForReward}`,
      headerChangeMsg: appleChangeMessage({
        businessName,
        current: card.state.points_current,
        total: program.pointsForReward,
        unitLabel: "points",
        rewardText: program.rewardText,
      }),
      remainingValue: String(remaining),
      remainingChangeMsg: "%@ points to your reward",
      progressBody: `${card.state.points_current} of ${program.pointsForReward} points · ${remaining} to go`,
      lifetimeBody: `${card.state.total_lifetime} points earned · ${card.state.rewards_redeemed} rewards redeemed${
        card.state.total_expired > 0 ? ` · ${card.state.total_expired} expired` : ""
      }`,
      termsBody:
        "Earn points on every purchase. Reward at the threshold above. Points may expire — see your earliest expiring batch on the activity page.",
      current: card.state.points_current,
      total: program.pointsForReward,
    };
  }
  // Default: stamps. Treat anything that isn't a clean (points, points) pair
  // as stamps and let the runtime gracefully degrade.
  const stampState =
    card.state.type === "stamp"
      ? card.state
      : { stamps_current: 0, total_lifetime: 0, rewards_redeemed: 0 };
  const stampsRequired =
    program.programType === "stamp" ? program.stampsRequired : 0;
  const remaining = Math.max(0, stampsRequired - stampState.stamps_current);
  return {
    headerLabel: "Stamps",
    headerValue: `${stampState.stamps_current} / ${stampsRequired}`,
    headerChangeMsg: appleChangeMessage({
      businessName,
      current: stampState.stamps_current,
      total: stampsRequired,
      unitLabel: "stamps",
      rewardText: program.rewardText,
    }),
    remainingValue: String(remaining),
    remainingChangeMsg: "%@ stamps to your reward",
    progressBody: `${stampState.stamps_current} of ${stampsRequired} stamps · ${remaining} to go`,
    lifetimeBody: `${stampState.total_lifetime} stamps collected · ${stampState.rewards_redeemed} rewards redeemed`,
    termsBody:
      "Show this pass at the counter to earn a stamp. One stamp per visit. Reward at the threshold above. Cards may expire after extended inactivity.",
    current: stampState.stamps_current,
    total: stampsRequired,
  };
}

export async function buildPkPass(
  merchant: AppleMerchantBranding,
  program: AppleProgramForWallet,
  card: AppleCardForWallet,
  liveUpdate?: LiveUpdateConfig
): Promise<Buffer | null> {
  const creds = await appleWalletCredentials();
  if (!creds) return null;

  const icons = await loadIcons();
  const bits = renderBits(program, card, merchant.businessName);

  // Precedence: defaults < merchant brand colour < the design the merchant
  // saved in the card builder — the same chain, in the same order, as the
  // customer page in apps/web/src/app/c/[qrToken]/page.tsx.
  //
  // Resolve it ONCE and paint both the strip and the pass body from it. These
  // used to run through separate fallback chains: buildStripSet fills in
  // DEFAULT_CARD_DESIGN internally, while passBg skipped straight from an
  // absent design to brandColor. So any program with no saved design got a
  // #14271C strip sitting on a #000000 pass — a visible seam on every card
  // that had never been through the editor, which is all of them today.
  const design: CardDesign = {
    ...DEFAULT_CARD_DESIGN,
    ...(merchant.brandColor ? { backgroundColor: merchant.brandColor } : {}),
    ...(program.design ?? {}),
  };

  // The strip is the merchant's card art. Best-effort: if rasterisation
  // fails we still ship a (plain) pass rather than none at all.
  const strips =
    program.programType === "stamp" && bits.total > 0 && bits.total <= 30
      ? buildStripSet(design, bits.current, bits.total, await loadBannerArt(merchant.id))
      : null;

  // The café's own logo, top-left of the pass.
  //
  // Google has shown this since Day 21 via `programLogo`; Apple showed only
  // `logoText`, the business name as text, so an owner who had uploaded a logo
  // saw it on Android and not on iPhone. Null is normal — no logo uploaded, or
  // an image we could not render — and the pass falls back to logoText exactly
  // as before.
  const passLogo = buildPassLogoSet(await loadLogoBytes(merchant.id));

  const passBg = design.backgroundColor;
  const passFg = design.foregroundColor;
  const passLabel = design.labelColor;

  try {
    const pass = new PKPass(
      icons,
      {
        signerCert: creds.signerCertPem,
        signerKey: creds.signerKeyPem,
        signerKeyPassphrase: creds.signerKeyPassphrase,
        wwdr: creds.wwdrPem,
      },
      {
        formatVersion: 1,
        passTypeIdentifier: creds.passTypeIdentifier,
        teamIdentifier: creds.teamIdentifier,
        serialNumber: card.id,
        organizationName: merchant.businessName,
        description: `${merchant.businessName} — ${program.name}`,
        logoText: merchant.businessName,
        foregroundColor: hexToRgb(passFg),
        backgroundColor: hexToRgb(passBg),
        labelColor: hexToRgb(passLabel),
        // Radius for the lock-screen trigger, in metres. Apple compares this
        // against its own default and uses the SMALLER value, so it can only
        // tighten the radius, never widen it. Omitted when there is nothing to
        // geofence, rather than set to a number that means nothing.
        ...(merchant.locations && merchant.locations.length > 0
          ? { maxDistance: APPLE_MAX_DISTANCE_METRES }
          : {}),
        ...(liveUpdate
          ? {
              webServiceURL: liveUpdate.webServiceURL,
              authenticationToken: liveUpdate.authenticationToken,
            }
          : {}),
      }
    );

    pass.type = "storeCard";

    if (strips) {
      // A storeCard renders primaryFields *on top of* the strip, so with
      // artwork present the primary slot is deliberately left empty and the
      // reward drops to a secondary field. Otherwise the reward text sits
      // across the stamp badges.
      for (const [name, buf] of Object.entries(strips)) {
        pass.addBuffer(name, buf);
      }
    }

    // Wallet shows logo.png in place of logoText when both are present, so
    // this silently upgrades every pass whose café has uploaded a logo.
    if (passLogo) {
      for (const [name, buf] of Object.entries(passLogo)) {
        pass.addBuffer(name, buf);
      }
    }

    // changeMessage drives the lock-screen notification: Wallet detects when
    // this field's value differs from the on-device copy after a pass
    // refresh and shows the message. `%@` is substituted with the new value.
    pass.headerFields.push({
      key: "balance",
      label: bits.headerLabel,
      value: bits.headerValue,
      changeMessage: bits.headerChangeMsg,
    });
    // Primary field renders huge and bold but truncates ~14 chars mid-word.
    // The reward is short and is what the customer cares about; program name
    // moves to a secondary field where it ellipsises cleanly. With a strip
    // present the primary slot stays empty (see above) and the reward moves
    // down beside the program name.
    if (!strips) {
      pass.primaryFields.push({
        key: "reward",
        label: "Reward",
        value: program.rewardText,
      });
      pass.secondaryFields.push(
        { key: "program", label: "Program", value: program.name },
        { key: "member", label: "Member", value: card.customerName ?? "Member" }
      );
    } else {
      pass.secondaryFields.push(
        { key: "reward", label: "Reward", value: program.rewardText },
        { key: "member", label: "Member", value: card.customerName ?? "Member" }
      );
    }
    pass.auxiliaryFields.push(
      {
        key: "remaining",
        label: "To go",
        value: bits.remainingValue,
        changeMessage: bits.remainingChangeMsg,
      },
      { key: "memberId", label: "Member ID", value: memberId(card.id) }
    );
    pass.backFields.push(
      { key: "progress", label: "Progress", value: bits.progressBody },
      { key: "lifetime", label: "Lifetime", value: bits.lifetimeBody },
      { key: "terms", label: "Terms", value: bits.termsBody }
    );

    pass.setBarcodes({
      format: "PKBarcodeFormatQR",
      message: card.qrToken,
      messageEncoding: "iso-8859-1",
      altText: memberId(card.id),
    });

    // Proximity: iOS surfaces the pass on the lock screen when the phone is
    // near one of these. Entirely an OS behaviour — nothing runs on our side,
    // and the device never tells us where it is.
    //
    // `relevantText` is the line shown on the lock screen, so it is
    // customer-facing copy, not a label. Apple caps the list at 10; the loader
    // already does too, and setLocations is skipped entirely when there are
    // none so the pass does not carry an empty array.
    if (merchant.locations && merchant.locations.length > 0) {
      pass.setLocations(
        ...merchant.locations.slice(0, 10).map((loc) => ({
          latitude: loc.latitude,
          longitude: loc.longitude,
          relevantText: `${loc.name} is nearby`,
        }))
      );
    }

    return pass.getAsBuffer();
  } catch (err) {
    logger.error(
      { err: (err as Error).message, cardId: card.id },
      "apple wallet: pass build failed"
    );
    return null;
  }
}
