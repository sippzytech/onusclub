import { z } from "zod";
import { STAMP_CHOICES, STAMP_ICON_IDS } from "./card-art.js";

// ---------- Auth ----------

export const AuthRequestInput = z.object({
  email: z.string().email().max(200),
});
export type AuthRequestInput = z.infer<typeof AuthRequestInput>;

export const AuthRequestResult = z.object({
  ok: z.literal(true),
  // Only populated in development to make local testing painless.
  devMagicLink: z.string().url().optional(),
});
export type AuthRequestResult = z.infer<typeof AuthRequestResult>;

export const AuthVerifyInput = z.object({
  token: z.string().min(32).max(64),
});
export type AuthVerifyInput = z.infer<typeof AuthVerifyInput>;

export const SessionUser = z.object({
  id: z.string(),
  email: z.string().email(),
  name: z.string().nullable(),
  role: z.enum(["owner", "staff"]),
  merchantId: z.string(),
});
export type SessionUser = z.infer<typeof SessionUser>;

export const Merchant = z.object({
  id: z.string(),
  businessName: z.string(),
  ownerEmail: z.string().email(),
  country: z.string(),
  status: z.enum(["active", "suspended", "trial"]),
});
export type Merchant = z.infer<typeof Merchant>;

export const AuthVerifyResult = z.object({
  jwt: z.string(),
  user: SessionUser,
  merchant: Merchant,
});
export type AuthVerifyResult = z.infer<typeof AuthVerifyResult>;

// ---------- Merchant signup ----------

export const MerchantSignupInput = z.object({
  businessName: z.string().min(1).max(200),
  ownerEmail: z.string().email().max(200),
  ownerName: z.string().max(200).optional(),
});
export type MerchantSignupInput = z.infer<typeof MerchantSignupInput>;

export const MerchantSignupResult = z.object({
  merchant: Merchant,
  user: SessionUser,
});
export type MerchantSignupResult = z.infer<typeof MerchantSignupResult>;

// ---------- Password auth ----------

/**
 * The trades offered as chips at signup. Each id is a card-template id from
 * card-templates.ts (so setup can open the matching template), plus "other".
 * Stored as merchants.business_type; order here is the order of the chips.
 */
export const BUSINESS_TYPES = [
  { id: "cafe", label: "Café" },
  { id: "bakery", label: "Bakery" },
  { id: "restaurant", label: "Restaurant" },
  { id: "bar", label: "Bar" },
  { id: "ice-cream", label: "Ice cream" },
  { id: "juice-bar", label: "Juice bar" },
  { id: "barber-shop", label: "Barber" },
  { id: "hair-salon", label: "Hair salon" },
  { id: "nail-studio", label: "Nail studio" },
  { id: "beauty-salon", label: "Beauty & spa" },
  { id: "gym", label: "Gym & fitness" },
  { id: "clothing", label: "Shop" },
  { id: "other", label: "Other" },
] as const;
export const BusinessType = z.enum(
  BUSINESS_TYPES.map((t) => t.id) as [(typeof BUSINESS_TYPES)[number]["id"], ...(typeof BUSINESS_TYPES)[number]["id"][]]
);
export type BusinessType = z.infer<typeof BusinessType>;

export const PasswordSignupInput = z.object({
  /**
   * Optional: the signup page asks only for email and password, and setup's
   * first screen names the business (PUT /v1/me/business). Until then the
   * café has business_name '' and no public_slug.
   */
  businessName: z.string().min(1).max(200).optional(),
  ownerEmail: z.string().email().max(200),
  ownerName: z.string().max(200).optional(),
  password: z.string().min(8).max(200),
  /** Optional so older clients keep working; the signup page always sends it. */
  businessType: BusinessType.optional(),
});
export type PasswordSignupInput = z.infer<typeof PasswordSignupInput>;

/**
 * Setup's first screen. Names the business, records its type, and — the first
 * time only — creates the public signup link from the name. The owner's own
 * name is ignored for Google accounts, whose name comes from Google.
 */
export const BusinessProfileInput = z.object({
  businessName: z.string().trim().min(1).max(200),
  businessType: BusinessType,
  ownerName: z.string().trim().min(1).max(200).optional(),
  // The card's look, picked in step 1. Saved as merchants.brand_color and
  // merchants.stamp_icon, and copied into every offer's design. Optional so
  // older clients keep working; omitted means "leave the card as it is".
  cardColor: z
    .string()
    .regex(/^#[0-9a-fA-F]{6}$/, "use a hex colour like #14271C")
    .optional(),
  // An icon id, or "custom" for the uploaded stamp image.
  stampIcon: z.enum(STAMP_CHOICES).optional(),
});
export type BusinessProfileInput = z.infer<typeof BusinessProfileInput>;

export const BusinessProfileResult = z.object({
  businessName: z.string(),
  businessType: BusinessType,
  publicSlug: z.string(),
});
export type BusinessProfileResult = z.infer<typeof BusinessProfileResult>;

export const PasswordLoginInput = z.object({
  email: z.string().email().max(200),
  password: z.string().min(1).max(200),
});
export type PasswordLoginInput = z.infer<typeof PasswordLoginInput>;

export const PasswordAuthResult = z.object({
  jwt: z.string(),
  user: SessionUser,
  merchant: Merchant,
  publicSlug: z.string(),
});
export type PasswordAuthResult = z.infer<typeof PasswordAuthResult>;

// ---------- Sign in with Google (Day 29) ----------
//
// Google Identity Services, ID-token flow. The browser gets a JWT signed by
// Google and posts the one string here; the api verifies it and mints its own
// JWT exactly as the password path does. No client secret, no redirect URI, no
// callback route, no state parameter — none of the OAuth-redirect bug classes
// apply.

export const GoogleAuthInput = z.object({
  /** The ID token from Google's button. Verified server-side; never decoded in the browser. */
  idToken: z.string().min(1).max(4000),
  /**
   * Only sent on the second call, after `needs_business_name`.
   *
   * Google gives us a person, not a business — and a merchant row cannot be
   * created without a name to generate the public slug from. So signup is two
   * calls with the same token rather than one.
   */
  businessName: z.string().min(1).max(200).optional(),
  /** Sent alongside businessName on the second call. */
  businessType: BusinessType.optional(),
  /**
   * Second call from /signup: create the café now, without a name, and let
   * setup ask for it. Without this (and without businessName) a token with no
   * account answers needs_business_name, which /login shows as "no account".
   */
  createAccount: z.boolean().optional(),
});
export type GoogleAuthInput = z.infer<typeof GoogleAuthInput>;

/**
 * A discriminated union rather than an error, because "no account yet" is a
 * normal outcome on `/signup` and only reads as a problem on `/login`. Letting
 * each page decide is cleaner than making one of them interpret a 4xx.
 *
 * Not an account-enumeration leak: the caller has just proved to Google that
 * they control this address, so they may know whether their own has an account.
 */
export const GoogleAuthResult = z.discriminatedUnion("status", [
  z.object({
    status: z.literal("authenticated"),
    jwt: z.string(),
    user: SessionUser,
    merchant: Merchant,
    publicSlug: z.string(),
  }),
  z.object({
    status: z.literal("needs_business_name"),
    /** Both from the VERIFIED token, so the UI can show them read-only. */
    email: z.string().email(),
    name: z.string().nullable(),
  }),
]);
export type GoogleAuthResult = z.infer<typeof GoogleAuthResult>;

// ---------- Merchant preferences (premium gate + cron switch) ----------

export const MerchantPreferences = z.object({
  isPremium: z.boolean(),
  cronsEnabled: z.boolean(),
});
export type MerchantPreferences = z.infer<typeof MerchantPreferences>;

// Trial state for the signed-in merchant, derived rather than stored: the
// database holds only `trial_ends_at`, and everything below is computed from it
// against now(). Keeping it derived means a trial cannot drift out of sync with
// its own expiry date.
export const TrialStatus = z.object({
  // ISO timestamp, or null for an account with no trial clock at all —
  // either pre-dating trials or deliberately taken off one.
  endsAt: z.string().nullable(),
  // Whole days remaining, floored, never negative. Null when there is no
  // clock. 0 means the last day — under 24 hours left but not yet past the
  // expiry — which reads as "ends today" rather than "has ended". Flooring is
  // what makes that state reachable at all; with ceil it never occurs.
  daysLeft: z.number().int().nonnegative().nullable(),
  expired: z.boolean(),
});
export type TrialStatus = z.infer<typeof TrialStatus>;

export const MerchantPreferencesInput = z.object({
  isPremium: z.boolean().optional(),
  cronsEnabled: z.boolean().optional(),
});
export type MerchantPreferencesInput = z.infer<typeof MerchantPreferencesInput>;

// ---------- Forgot / reset password ----------

export const ForgotPasswordInput = z.object({
  email: z.string().email().max(200),
});
export type ForgotPasswordInput = z.infer<typeof ForgotPasswordInput>;

export const ForgotPasswordResult = z.object({
  ok: z.literal(true),
  // Only present in dev so smoke tests don't need Resend to verify the flow.
  devResetLink: z.string().url().optional(),
});
export type ForgotPasswordResult = z.infer<typeof ForgotPasswordResult>;

export const ResetPasswordInput = z.object({
  token: z.string().min(32).max(64),
  password: z.string().min(8).max(200),
});
export type ResetPasswordInput = z.infer<typeof ResetPasswordInput>;

// ---------- Staff (team) accounts ----------

export const StaffMember = z.object({
  id: z.string(),
  email: z.string().email(),
  name: z.string().nullable(),
  role: z.enum(["owner", "staff"]),
  createdAt: z.string(),
});
export type StaffMember = z.infer<typeof StaffMember>;

export const StaffCreateInput = z.object({
  email: z.string().email().max(200),
  name: z.string().max(200).optional(),
  password: z.string().min(8).max(200),
});
export type StaffCreateInput = z.infer<typeof StaffCreateInput>;

// ---------- Programs ----------

/**
 * Most stamps a card may require.
 *
 * This is a DESIGN limit, not a business one. The wallet strip is a fixed
 * 375×144pt band; past about a dozen badges they shrink to the point where the
 * icon inside them is unreadable at arm's length, which is the only distance a
 * loyalty card is ever read at. `balancedColumns` lays 12 out as a tidy 4×3 —
 * 13 would be 5+5+3 with a hole in it.
 *
 * ⚠️ Raising this means re-checking `renderCardStrip`, not just this number.
 * It was 100, which no layout could ever have rendered legibly.
 */
export const MAX_STAMPS_REQUIRED = 12;

export const StampProgramCreateInput = z.object({
  programType: z.literal("stamp"),
  name: z.string().min(1).max(200),
  stampsRequired: z.number().int().positive().max(MAX_STAMPS_REQUIRED),
  rewardText: z.string().min(1).max(500),
  // Optional: card expires after this many days of inactivity (no stamp /
  // redeem events). The expiry sweep flips status to 'expired' and PATCHes
  // the Wallet pass to state EXPIRED so it moves to Inactive in Wallet.
  expiryDays: z.number().int().positive().max(3650).optional(),
});
export type StampProgramCreateInput = z.infer<typeof StampProgramCreateInput>;

// Body for PATCH /v1/programs/:id: change an offer after it exists (the Card
// page). Every field optional, at least one required. The type cannot change:
// a stamp card's state cannot become a points balance. The stamp count and
// points target apply to everyone already collecting, which the UI says
// before saving.
export const ProgramUpdateInput = z
  .object({
    name: z.string().trim().min(1).max(200).optional(),
    rewardText: z.string().trim().min(1).max(500).optional(),
    stampsRequired: z.number().int().positive().max(MAX_STAMPS_REQUIRED).optional(),
    pointsForReward: z.number().int().positive().max(1_000_000).optional(),
    pointsPerEuro: z.number().positive().max(1000).optional(),
  })
  .refine((v) => Object.values(v).some((x) => x !== undefined), "nothing to change");
export type ProgramUpdateInput = z.infer<typeof ProgramUpdateInput>;

export const PointsProgramCreateInput = z.object({
  programType: z.literal("points"),
  name: z.string().min(1).max(200),
  rewardText: z.string().min(1).max(500),
  // 1 € spent → N points. Defaults to 1 client-side but the API requires it
  // explicitly so there's no ambiguity about a merchant's rule.
  pointsPerEuro: z.number().positive().max(1000),
  // Threshold for the reward (1000 = "1000 points = free coffee").
  pointsForReward: z.number().int().positive().max(1_000_000),
  // Per-batch expiry. Each "add points" transaction gets its own expires_at
  // = NOW + batchExpiryDays. Omit for batches that never expire.
  batchExpiryDays: z.number().int().positive().max(3650).optional(),
});
export type PointsProgramCreateInput = z.infer<typeof PointsProgramCreateInput>;

// Discriminated union so the create endpoint can switch on programType.
// Clients legacy enough to omit programType default to "stamp" via a
// preprocessor in routes/programs.ts (keeps Day 1-13 callers working).
export const ProgramCreateInput = z.discriminatedUnion("programType", [
  StampProgramCreateInput,
  PointsProgramCreateInput,
]);
export type ProgramCreateInput = z.infer<typeof ProgramCreateInput>;

export const Program = z.object({
  id: z.string(),
  merchantId: z.string(),
  name: z.string(),
  programType: z.enum([
    "stamp",
    "points",
    "membership",
    "multipass",
    "discount",
    "cashback",
    "gift",
    "coupon",
  ]),
  configJson: z.unknown(),
  rewardText: z.string(),
  active: z.boolean(),
  createdAt: z.string(),
});
export type Program = z.infer<typeof Program>;

// ---------- Customers ----------

export const CustomerCreateInput = z
  .object({
    name: z.string().min(1).max(200),
    phone: z.string().max(20).optional(),
    email: z.string().email().max(200).optional(),
    // ISO date string like "1990-04-23". Year is stored but the sweep matches
    // on month+day only, so any year is fine.
    birthday: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/, "use YYYY-MM-DD")
      .optional(),
  })
  .refine((v) => (v.phone && v.phone.trim() !== "") || (v.email && v.email.trim() !== ""), {
    message: "phone or email is required",
  });
export type CustomerCreateInput = z.infer<typeof CustomerCreateInput>;

export const Customer = z.object({
  id: z.string(),
  merchantId: z.string(),
  name: z.string().nullable(),
  phone: z.string().nullable(),
  email: z.string().nullable(),
  birthday: z.string().nullable(),
  createdAt: z.string(),
});
export type Customer = z.infer<typeof Customer>;

// ---------- Cards ----------

export const CardCreateInput = z.object({
  customerId: z.string().min(1),
  programId: z.string().min(1),
  // Email the customer their card (wallet save links) when they have an
  // email address. Defaults to true, as before. The Customers page's "Add
  // customer" sends false: it shows the card's QR at the counter first and
  // offers the email as a choice.
  sendInvite: z.boolean().optional(),
});
export type CardCreateInput = z.infer<typeof CardCreateInput>;


export const Card = z.object({
  id: z.string(),
  merchantId: z.string(),
  customerId: z.string(),
  programId: z.string(),
  customerName: z.string().nullable(),
  programName: z.string(),
  programType: z.enum(["stamp", "points"]),
  // For stamp programs: the threshold number of stamps. 0 for points programs.
  stampsRequired: z.number().int().nonnegative(),
  // For points programs: threshold + euro→points rate. Null for stamp programs.
  pointsForReward: z.number().int().positive().nullable(),
  pointsPerEuro: z.number().positive().nullable(),
  cardState: z.unknown(), // typed at usage site via the CardState union from index.ts
  /**
   * The program's saved card design, or null when it has never been styled.
   *
   * Carried on the card because the dashboard's "this is what your customer
   * sees" preview had no way to reach it: it rendered DEFAULT_CARD_DESIGN for
   * every card regardless of what the café had saved, so a merchant who
   * restyled their card saw the old one there while the real customer page
   * and the wallet pass both showed the new one. Reported from production
   * 2026-10-08.
   *
   * `program_config` is already SELECTed by every query that builds a Card, so
   * this costs nothing extra to populate.
   */
  design: z.unknown().nullable(),
  qrToken: z.string(),
  status: z.enum(["active", "blocked", "expired"]),
  rewardText: z.string(),
  createdAt: z.string(),
  lastEventAt: z.string().nullable(),
});
export type Card = z.infer<typeof Card>;

// Body for POST /v1/cards/:id/add-points. Merchant enters the transaction
// amount; the api computes points = amount * program.pointsPerEuro (floored).
export const AddPointsInput = z.object({
  amount: z.number().positive().max(100_000),
});
export type AddPointsInput = z.infer<typeof AddPointsInput>;

// Body for POST /v1/cards/:id/stamp and /:id/redeem. Both used to take no
// body at all; `amount` is the optional sale amount in euros (Day 15 revenue
// capture). Omitting it stamps exactly as before — the merchant skipped the
// prompt — and leaves card_events.amount_cents NULL.
//
// Money crosses the wire in euros because that is the unit a human types at
// the till. The api converts once, at the write boundary, and stores integer
// cents. Nothing downstream of that boundary deals in floats.
export const CardActionInput = z.object({
  amount: z.number().positive().max(100_000).optional(),
});
export type CardActionInput = z.infer<typeof CardActionInput>;

// Body for PATCH /v1/card-events/:id/amount — attaches a sale amount to an
// event that already happened.
//
// The scanner needs this because a stamp must apply the instant the QR is
// read: the one-stamp-per-day rule can reject the scan, and finding that out
// *after* typing an amount would be a worse trade than typing it after. So
// the stamp lands first and the amount is attached to the resulting event.
export const CardEventAmountInput = z.object({
  amount: z.number().positive().max(100_000),
});
export type CardEventAmountInput = z.infer<typeof CardEventAmountInput>;

export const CardEvent = z.object({
  id: z.number(),
  cardId: z.string(),
  eventType: z.enum([
    "stamp",
    "redeem",
    "reset",
    "manual_adjust",
    "points_add",
    "review_reward",
    "signup",
    "expire",
  ]),
  deltaJson: z.unknown(),
  // Sale amount attributed to this event, in integer minor units. NULL means
  // no amount was captured (prompt skipped, or the event predates Day 15) —
  // deliberately distinct from 0, which would be a real zero-value sale.
  amountCents: z.number().int().nonnegative().nullable(),
  note: z.string().nullable(),
  createdAt: z.string(),
});
export type CardEvent = z.infer<typeof CardEvent>;

export const CardDetail = z.object({
  card: Card,
  events: z.array(CardEvent),
});
export type CardDetail = z.infer<typeof CardDetail>;

// ---------- Wallet ----------

export const WalletLink = z.object({
  available: z.boolean(),
  url: z.string().url().nullable(),
});
export type WalletLink = z.infer<typeof WalletLink>;

// ---------- Scan ----------

export const ScanInput = z.object({
  qrToken: z.string().length(64),
  // Stamp cards: "auto" stamps when below threshold, redeems when at threshold.
  // Points cards: "auto" returns needs_amount (UI must collect the bill
  // amount before re-calling with action='add-points' + amount).
  // "add-points" + amount is the points equivalent of "stamp" for stamp cards.
  action: z.enum(["auto", "stamp", "redeem", "add-points"]).default("auto"),
  // The sale amount in euros. Two jobs, one field:
  //   - action='add-points' → REQUIRED. Drives the maths: the api computes
  //     points = floor(amount × points_per_euro).
  //   - action='stamp' / 'redeem' / 'auto' on a stamp card → OPTIONAL, and
  //     purely for revenue reporting. The stamp itself is unaffected.
  // Either way it lands in card_events.amount_cents, so revenue aggregates
  // read one column regardless of program type.
  amount: z.number().positive().max(100_000).optional(),
});
export type ScanInput = z.infer<typeof ScanInput>;

// Discriminated union: "applied" = something happened, "needs_amount" = the
// scanner UI needs to collect the bill amount from the merchant before
// re-calling scan with action='add-points'. Points cards on action='auto'
// always return needs_amount.
export const ScanResultApplied = z.object({
  status: z.literal("applied"),
  detail: CardDetail,
  appliedAction: z.enum(["stamp", "redeem", "add-points"]),
});
export type ScanResultApplied = z.infer<typeof ScanResultApplied>;

export const ScanResultNeedsAmount = z.object({
  status: z.literal("needs_amount"),
  cardId: z.string(),
  programType: z.literal("points"),
  customerName: z.string().nullable(),
  programName: z.string(),
  rewardText: z.string(),
  currentBalance: z.number().int().nonnegative(),
  pointsForReward: z.number().int().positive(),
  pointsPerEuro: z.number().positive(),
  // True when currentBalance >= pointsForReward, so the UI can show a
  // "Redeem reward" button alongside the "Add transaction" input.
  eligibleToRedeem: z.boolean(),
});
export type ScanResultNeedsAmount = z.infer<typeof ScanResultNeedsAmount>;

export const ScanResult = z.discriminatedUnion("status", [
  ScanResultApplied,
  ScanResultNeedsAmount,
]);
export type ScanResult = z.infer<typeof ScanResult>;

// ---------- Public per-merchant signup (customer-facing QR flow) ----------

export const PublicProgram = z.object({
  id: z.string(),
  name: z.string(),
  stampsRequired: z.number().int().positive(),
  rewardText: z.string(),
  // The card's saved design, so the join page can show the card the
  // customer is about to get. Optional for older clients.
  design: z.unknown().nullable().optional(),
});
export type PublicProgram = z.infer<typeof PublicProgram>;

export const PublicMerchant = z.object({
  businessName: z.string(),
  brandColor: z.string().nullable(),
  logoUrl: z.string().nullable(),
  // The banner photo and own stamp image, also for the join page's card.
  bannerUrl: z.string().nullable().optional(),
  stampImageUrl: z.string().nullable().optional(),
  publicSlug: z.string(),
  programs: z.array(PublicProgram),
});
export type PublicMerchant = z.infer<typeof PublicMerchant>;

export const PublicEnrolInput = z
  .object({
    // Optional ONLY because a Google token supplies it. See the refine below.
    name: z.string().min(1).max(200).optional(),
    phone: z.string().max(20).optional(),
    email: z.string().email().max(200).optional(),
    birthday: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/, "use YYYY-MM-DD")
      .optional(),
    programId: z.string().min(1),
    /**
     * Google ID token from the enrolment page's Google button (Day 29).
     *
     * 🚨 When this is present the server takes name and email from the
     * VERIFIED token and discards whatever `name` / `email` the body sent.
     * Merely checking that a token is valid while still reading the body's
     * email would let a caller present their own real token alongside someone
     * else's address — enrolling as, and later being recognised as, a person
     * they are not. See the enrol handler in apps/api/src/routes/public.ts.
     *
     * `birthday` and `programId` still come from the form: Google does not
     * return a birthday without an extra scope and a People API call, and most
     * accounts have never set one.
     */
    googleIdToken: z.string().min(1).max(4000).optional(),
  })
  .refine(
    (v) =>
      // A verified Google identity carries the name, so it satisfies this on
      // its own. Otherwise only a name is required: phone, email and
      // birthday are all optional (the owner's call, to make joining at the
      // counter as quick as possible). Without a phone or email the api
      // cannot recognise a returning customer, so joining twice makes two
      // cards; the form says so next to those fields.
      (v.googleIdToken && v.googleIdToken.trim() !== "") || (v.name !== undefined && v.name.trim() !== ""),
    { message: "please add your name" }
  );
export type PublicEnrolInput = z.infer<typeof PublicEnrolInput>;

export const PublicEnrolResult = z.object({
  walletSaveUrl: z.string().url().nullable(),
  /**
   * The new (or existing) card's QR token — Day 31.
   *
   * 🚨 Added because this object previously carried only `walletSaveUrl`, and
   * `walletSaveUrl` is **Google Wallet only**. With no token, the enrolment
   * success screen had no way to reach
   * `GET /v1/public/c/:qrToken/apple-pass`, so it offered a Google Wallet
   * button and nothing else — to everyone, including iPhone users, at the
   * counter, immediately after signing up.
   *
   * Apple Wallet has worked since Day 11-12 and `/c/[qrToken]` showed both
   * buttons correctly the whole time, which is why nobody noticed: the page
   * that gets tested was fine, and every merchant in production is test data.
   *
   * Optional only so an older client that ignores it still parses.
   */
  qrToken: z.string().optional(),
  // true if we matched an existing customer by email/phone and returned that
  // card instead of creating a new one. UI uses this to show "Welcome back".
  existing: z.boolean(),
});
export type PublicEnrolResult = z.infer<typeof PublicEnrolResult>;

// ---------- Card design ----------
//
// Stored in loyalty_programs.config_json.design — no migration, per the
// polymorphic-config convention in CLAUDE.md. Every field is optional: a
// PATCH sends only what changed, and the renderer fills the rest from
// DEFAULT_CARD_DESIGN.
//
// Colours are validated here rather than only at render time so a bad value
// is rejected at the API boundary instead of silently falling back.
const HEX_COLOR = z
  .string()
  .regex(/^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/, "must be a hex colour like #14271C");

export const CardDesignInput = z.object({
  backgroundColor: HEX_COLOR.optional(),
  foregroundColor: HEX_COLOR.optional(),
  labelColor: HEX_COLOR.optional(),
  stampIcon: z.enum(STAMP_ICON_IDS).optional(),
  stampFilledColor: HEX_COLOR.optional(),
  stampEmptyColor: HEX_COLOR.optional(),
  badgeStyle: z.enum(["filled", "outline", "bare"]).optional(),
  stampImage: z.boolean().optional(),
  pattern: z.enum(["icon-tile"]).nullable().optional(),
  patternOpacity: z.number().min(0).max(1).optional(),
  titleText: z.string().max(60).optional(),
  progressLabel: z.string().max(40).optional(),
  rewardsLabel: z.string().max(40).optional(),
});
export type CardDesignInput = z.infer<typeof CardDesignInput>;

// Customer-facing read of their own card. Sanitised — only the customer's
// data, no merchant secrets. Access controlled solely by knowledge of the
// 64-char qr_token (unguessable).
export const PublicCardView = z.object({
  businessName: z.string(),
  brandColor: z.string().nullable(),
  customerName: z.string().nullable(),
  programName: z.string(),
  programType: z.enum(["stamp", "points"]),
  rewardText: z.string(),
  // For stamp programs: `currentValue` = stamps_current, `targetValue` =
  // stamps_required, `unitLabel` = "stamps".
  // For points programs: `currentValue` = points_current (sum of non-expired
  // batches), `targetValue` = points_for_reward, `unitLabel` = "points".
  // Old `stampsCurrent` / `stampsRequired` retained for legacy clients but
  // populated with the points equivalents when programType=points.
  currentValue: z.number().int(),
  targetValue: z.number().int(),
  unitLabel: z.enum(["stamps", "points"]),
  stampsCurrent: z.number().int(),
  stampsRequired: z.number().int(),
  rewardsRedeemed: z.number().int(),
  status: z.enum(["active", "blocked", "expired"]),
  walletSaveUrl: z.string().url().nullable(),
  // Per-program visual design (loyalty_programs.config_json.design). Null when
  // the merchant has not customised the card — the renderer falls back to
  // DEFAULT_CARD_DESIGN plus the merchant brand colour.
  design: CardDesignInput.nullable().optional(),
  /** The café's own stamp image; drawn only when design.stampImage is true. */
  stampImageUrl: z.string().nullable().optional(),
  // For the card page's wallet-style card. Optional for older clients.
  logoUrl: z.string().nullable().optional(),
  bannerUrl: z.string().nullable().optional(),
  /**
   * Where to send a customer who wants to leave a Google review, or null.
   *
   * ⚠️ Null unless the café enabled it AND set a valid link AND this customer
   * redeemed something recently. The api decides — the page must not re-derive
   * the rule, or the two drift and the prompt starts appearing when it should
   * not.
   *
   * Nothing is offered in return for using it. See reviews.ts for why that is
   * not a product choice.
   */
  reviewUrl: z.string().nullable().optional(),
  /** Last `redeem` event, ISO. Drives the review prompt's window. */
  lastRedeemedAt: z.string().nullable().optional(),
});
export type PublicCardView = z.infer<typeof PublicCardView>;

export const RfmSegment = z.enum([
  "champions", // recent and frequent — ask these people for a Google review
  "promising", // recent, a few visits — nudge toward becoming regulars
  "new", // recent first visit — visit two is where loyalty sticks or dies
  "at_risk", // used to come often, gone quiet — the win-back money
  "sleeping", // occasional, gone quiet — cheap to re-engage, low expectation
  "lost", // long gone — stop spending attention here
]);
export type RfmSegment = z.infer<typeof RfmSegment>;

// ---------- Messaging (broadcasts + sweeps) ----------

export const AudienceFilter = z.object({
  // Send only to cards where total_lifetime stamps is at least this number.
  minLifetimeStamps: z.number().int().nonnegative().max(10000).optional(),
  // Send only to customers whose birthday month matches the current
  // server-side calendar month.
  withBirthdayThisMonth: z.boolean().optional(),
  // Send only to cards under this specific program id (must belong to merchant).
  programId: z.string().optional(),
  // Send only to customers currently in this RFM segment. This is the point of
  // segmentation: "message the 20 people about to churn" instead of all 200.
  rfmSegment: RfmSegment.optional(),
});
export type AudienceFilter = z.infer<typeof AudienceFilter>;

// Hard ceilings on wallet message copy, named rather than inlined because two
// things must agree on them: the composer the merchant types into, and the AI
// drafter that writes copy *for* that composer. A draft that cannot be posted
// back through BroadcastCreateInput is not a draft, it is a bug — so the
// drafter validates against the same numbers rather than its own idea of them.
export const BROADCAST_HEADER_MAX = 60;
export const BROADCAST_BODY_MAX = 200;

export const BroadcastCreateInput = z.object({
  header: z.string().min(1).max(BROADCAST_HEADER_MAX),
  body: z.string().min(1).max(BROADCAST_BODY_MAX),
  audienceFilter: AudienceFilter.optional(),
});
export type BroadcastCreateInput = z.infer<typeof BroadcastCreateInput>;

// ---------- AI campaign drafts (Day 28) ----------
//
// Claude writes campaign copy; it never sends it. The response fills the
// composer the merchant is already looking at, and the existing Send button is
// untouched — the only thing between a generated sentence and a real
// customer's lock screen is a human pressing it.

export const DraftLanguage = z.enum(["nl", "en"]);
export type DraftLanguage = z.infer<typeof DraftLanguage>;

export const CampaignDraftInput = z.object({
  // Who the campaign is for. Optional: "all active customers" is a legitimate
  // broadcast, and the drafter handles it by writing for a general audience.
  rfmSegment: RfmSegment.optional(),
  // Lets the copy name the actual reward instead of saying "your reward".
  programId: z.string().optional(),
  // What the café wants to say, in their own words. The single most valuable
  // field — "nieuwe winterkaart" produces copy nothing else can.
  occasion: z.string().max(200).optional(),
  // Defaults from merchants.country on the server, not here, so the client
  // never has to know the rule.
  language: DraftLanguage.optional(),
});
export type CampaignDraftInput = z.infer<typeof CampaignDraftInput>;

// One option. Deliberately the exact shape the composer's two inputs hold.
export const CampaignDraft = z.object({
  header: z.string().min(1).max(BROADCAST_HEADER_MAX),
  body: z.string().min(1).max(BROADCAST_BODY_MAX),
});
export type CampaignDraft = z.infer<typeof CampaignDraft>;

export const CampaignDraftResponse = z.object({
  drafts: z.array(CampaignDraft),
  language: DraftLanguage,
  // Echoed back so the UI can say "written for the 23 people at risk" instead
  // of presenting the copy as if it came from nowhere.
  audienceCount: z.number().int().nonnegative().nullable(),
});
export type CampaignDraftResponse = z.infer<typeof CampaignDraftResponse>;

/** How many options one call asks for. Three is enough to choose, few enough to read. */
export const CAMPAIGN_DRAFT_COUNT = 3;

export const RunStatus = z.enum(["running", "completed", "failed"]);
export type RunStatus = z.infer<typeof RunStatus>;

export const Broadcast = z.object({
  id: z.string(),
  merchantId: z.string(),
  header: z.string(),
  body: z.string(),
  audienceFilter: AudienceFilter.nullable().optional(),
  status: RunStatus,
  scanned: z.number().int(),
  sent: z.number().int(),
  failed: z.number().int(),
  startedAt: z.string(),
  finishedAt: z.string().nullable(),
});
export type Broadcast = z.infer<typeof Broadcast>;

export const SweepType = z.enum(["birthday", "inactivity"]);
export type SweepType = z.infer<typeof SweepType>;

export const SweepRun = z.object({
  id: z.string(),
  sweepType: SweepType,
  status: RunStatus,
  scanned: z.number().int(),
  sent: z.number().int(),
  failed: z.number().int(),
  startedAt: z.string(),
  finishedAt: z.string().nullable(),
  errorMessage: z.string().nullable(),
});
export type SweepRun = z.infer<typeof SweepRun>;

export const DeliveryStatus = z.enum(["pending", "sent", "failed"]);
export type DeliveryStatus = z.infer<typeof DeliveryStatus>;

export const MessageDelivery = z.object({
  id: z.number(),
  sourceType: z.enum(["broadcast", "birthday", "inactivity"]),
  sourceId: z.string(),
  merchantId: z.string(),
  cardId: z.string(),
  customerId: z.string(),
  customerName: z.string().nullable(),
  programName: z.string(),
  status: DeliveryStatus,
  attempts: z.number().int(),
  lastError: z.string().nullable(),
  lastAttemptAt: z.string().nullable(),
  createdAt: z.string(),
});
export type MessageDelivery = z.infer<typeof MessageDelivery>;

// Unified "feed item" shape so the Messages tab can render broadcasts and
// sweep runs in one chronological list.
export const MessageFeedItem = z.object({
  kind: z.enum(["broadcast", "sweep"]),
  id: z.string(),
  sweepType: SweepType.optional(),
  header: z.string(), // broadcast header or "Birthday sweep" / "Inactivity sweep"
  body: z.string().nullable(), // broadcast body, null for sweeps
  status: RunStatus,
  scanned: z.number().int(),
  sent: z.number().int(),
  failed: z.number().int(),
  startedAt: z.string(),
  finishedAt: z.string().nullable(),
});
export type MessageFeedItem = z.infer<typeof MessageFeedItem>;

// ---------- Removing and blocking customers (Day 32) ----------
//
// Two different things, deliberately separated:
//
//   Remove  deletes the customer and cascades their cards and history. They
//           can enrol again from zero — a fresh start is the point.
//   Block   stops them enrolling again at all, and blocks the cards they hold.
//
// A block is keyed on a one-way hash of email/phone, so it survives the café
// being deleted. See apps/api/src/db/migrations/018_customer_blocks.sql.

export const BlockScope = z.enum([
  // This café only. The only scope a café owner may use.
  "merchant",
  // Every café. Platform admin only.
  "platform",
]);
export type BlockScope = z.infer<typeof BlockScope>;

export const CustomerBlockInput = z.object({
  /**
   * Required, and min 3 so it cannot be a keystroke. A block nobody can
   * review later is one nobody can safely lift — same rule as the admin
   * balance adjustments.
   */
  reason: z.string().min(3).max(500),
  /** Omitted means "merchant". Only an admin may send "platform". */
  scope: BlockScope.optional(),
});
export type CustomerBlockInput = z.infer<typeof CustomerBlockInput>;

export const CustomerBlock = z.object({
  id: z.number(),
  /** Null means platform-wide. */
  merchantId: z.string().nullable(),
  /** Masked — "ja•••@gmail.com". Never a usable contact detail. */
  displayHint: z.string(),
  reason: z.string(),
  actorEmail: z.string(),
  createdAt: z.string(),
});
export type CustomerBlock = z.infer<typeof CustomerBlock>;

// ---------- The cross-café customer view (Day 32, Stage 2) ----------
//
// 💡 Derived, not stored. There is no master customer table and deliberately
// so: `customers` already holds email and phone per merchant, so the same
// person at three cafés is three rows differing only by merchant_id. Grouping
// at query time cannot drift from its source; a second copy would have to be
// kept correct on every enrol, edit, merge and delete.

export const CustomerIdentityCafe = z.object({
  customerId: z.string(),
  merchantId: z.string(),
  businessName: z.string(),
  activeCards: z.number().int().nonnegative(),
  /**
   * From `customer_blocks`, not from card status.
   *
   * ⚠️ A customer with no cards can still be blocked, so counting blocked
   * cards would show a blocked person as fine. Card status is a side effect
   * of blocking; the block list is the authority.
   */
  blocked: z.boolean(),
});
export type CustomerIdentityCafe = z.infer<typeof CustomerIdentityCafe>;

export const CustomerIdentity = z.object({
  /**
   * The first customer id in the group, used as a handle by the UI.
   *
   * ⚠️ NOT a stable identifier for the person. There is no master row, so
   * this changes if that café deletes them. Do not store it anywhere.
   */
  key: z.string(),
  /** A platform-wide block, which marks every café they appear at. */
  blockedEverywhere: z.boolean(),
  name: z.string().nullable(),
  email: z.string().nullable(),
  phone: z.string().nullable(),
  /** Every live café they hold a card at. Deleted cafés are gone entirely. */
  cafes: z.array(CustomerIdentityCafe),
});
export type CustomerIdentity = z.infer<typeof CustomerIdentity>;

// ---------- Deleting a café (Day 32, Stage 2) ----------

export const MerchantDeleteInput = z.object({
  /**
   * The platform deletion code. Gates a cascade that cannot be undone, so it
   * is required rather than optional — see 019_merchant_deletion.sql for what
   * it does and does not protect against.
   */
  code: z.string().min(1).max(200),
  /** Recorded on the tombstone and the audit row. */
  reason: z.string().min(3).max(500),
});
export type MerchantDeleteInput = z.infer<typeof MerchantDeleteInput>;

export const DeleteCodeInput = z.object({
  // Four characters minimum: the seeded value is '1234', and a one-character
  // code would make the confirm step decorative.
  code: z.string().min(4).max(100),
});
export type DeleteCodeInput = z.infer<typeof DeleteCodeInput>;

// ---------- Analytics (Day 15) ----------

// One row of the Overview page's activity feed. Reads straight from
// card_events rather than being inferred from loyalty_cards.last_event_at,
// so a card stamped three times today shows as three entries and each one
// carries its own sale amount.
export const ActivityEvent = z.object({
  id: z.number(),
  cardId: z.string(),
  customerName: z.string().nullable(),
  programName: z.string(),
  eventType: CardEvent.shape.eventType,
  amountCents: z.number().int().nonnegative().nullable(),
  createdAt: z.string(),
});
export type ActivityEvent = z.infer<typeof ActivityEvent>;

// Payload for GET /v1/analytics/overview.
//
// Revenue and AOV cover only events that actually carried an amount. If a
// merchant skips the amount prompt on half their scans, `transactions` counts
// the half that were captured — otherwise AOV would be revenue divided by
// every scan, which understates the real basket size.
export const AnalyticsOverview = z.object({
  currencyCode: z.string().length(3),
  // Rolling windows, both anchored on now() rather than calendar boundaries.
  revenueCents7d: z.number().int().nonnegative(),
  revenueCents30d: z.number().int().nonnegative(),
  // Count of amount-carrying events in the last 7 days — the AOV denominator.
  transactions7d: z.number().int().nonnegative(),
  // Null when transactions7d is 0: there is no average of nothing, and the UI
  // should render a dash instead of a misleading €0.00.
  aovCents7d: z.number().int().nonnegative().nullable(),
  recentEvents: z.array(ActivityEvent),
});
export type AnalyticsOverview = z.infer<typeof AnalyticsOverview>;

// ---------- Analytics detail (Day 17) ----------

export const AnalyticsRange = z.enum(["7d", "30d", "90d", "12m"]);
export type AnalyticsRange = z.infer<typeof AnalyticsRange>;

// One point on the trend charts. `date` is a calendar date in the MERCHANT's
// timezone, not UTC — a stamp at 00:30 in Amsterdam is 22:30 UTC the previous
// day, and bucketing that into the wrong day is the kind of error nobody
// notices because the chart still looks plausible.
export const AnalyticsDayBucket = z.object({
  date: z.string(), // YYYY-MM-DD, merchant-local
  visits: z.number().int().nonnegative(),
  revenueCents: z.number().int().nonnegative(),
});
export type AnalyticsDayBucket = z.infer<typeof AnalyticsDayBucket>;

// Busiest-hours histogram. Always 24 entries, 0..23, merchant-local, so the
// UI can render a fixed axis without filling gaps itself.
export const AnalyticsHourBucket = z.object({
  hour: z.number().int().min(0).max(23),
  visits: z.number().int().nonnegative(),
});
export type AnalyticsHourBucket = z.infer<typeof AnalyticsHourBucket>;

export const AnalyticsTopMember = z.object({
  cardId: z.string(),
  customerName: z.string().nullable(),
  visits: z.number().int().nonnegative(),
  revenueCents: z.number().int().nonnegative(),
});
export type AnalyticsTopMember = z.infer<typeof AnalyticsTopMember>;

// Payload for GET /v1/analytics/detail?range=…
//
// "Visits" means stamp + points_add events: the moments a customer actually
// came in and transacted. Deliberately excludes signup (joining is not a
// visit) and expire (a cron, not a person).
export const AnalyticsDetail = z.object({
  range: AnalyticsRange,
  // Echoed back so the UI can label axes honestly rather than assuming the
  // viewer's own timezone matches the merchant's.
  timezone: z.string(),
  currencyCode: z.string().length(3),
  series: z.array(AnalyticsDayBucket),
  hours: z.array(AnalyticsHourBucket),
  // A card counts as "returning" when it has more than one visit INSIDE the
  // selected range. A long-standing customer with a single visit this week is
  // new-to-this-period, which is what the chart is actually asking.
  newCards: z.number().int().nonnegative(),
  returningCards: z.number().int().nonnegative(),
  topByVisits: z.array(AnalyticsTopMember),
  topByRevenue: z.array(AnalyticsTopMember),
  totalVisits: z.number().int().nonnegative(),
  totalRevenueCents: z.number().int().nonnegative(),
  // Null rather than 0 when nothing was captured — same reasoning as
  // AnalyticsOverview.aovCents7d.
  aovCents: z.number().int().nonnegative().nullable(),
});
export type AnalyticsDetail = z.infer<typeof AnalyticsDetail>;

// ---------- Marketing site leads (Day 18) ----------

export const LeadSource = z.enum(["demo", "newsletter"]);
export type LeadSource = z.infer<typeof LeadSource>;

// Body for POST /v1/public/leads.
//
// Only `source` and `email` are required: the newsletter form collects nothing
// else, and a half-filled demo form is still a lead worth keeping. Validation
// that rejects a real prospect is worse than a row with null columns.
export const LeadInput = z.object({
  source: LeadSource,
  email: z.string().email().max(200),
  name: z.string().max(200).optional(),
  phone: z.string().max(40).optional(),
  businessName: z.string().max(200).optional(),
  businessType: z.string().max(100).optional(),
  message: z.string().max(5000).optional(),
  referer: z.string().max(500).optional(),
  // Honeypot. Hidden in the markup, so a human never fills it and a bot that
  // fills every input does. A filled value is answered 200 and dropped — a
  // visible rejection just teaches the bot to try again.
  website: z.string().max(200).optional(),
});
export type LeadInput = z.infer<typeof LeadInput>;

export const LeadResult = z.object({ ok: z.boolean() });
export type LeadResult = z.infer<typeof LeadResult>;

// ---------- Customer CSV import / export (Day 19) ----------

export const CustomerImportInput = z.object({
  // Raw CSV text. The browser reads the file and posts its contents, which
  // avoids multipart handling in an api that has none.
  csv: z.string().min(1).max(2_000_000),
  // Preview without writing. A café importing its only customer list should
  // be able to see what will happen before it happens.
  dryRun: z.boolean().optional().default(false),
  // Optionally enrol every imported customer on this program.
  programId: z.string().uuid().optional(),
  // Also email each new card to its customer. Off by default, and an
  // explicit choice in the UI: people on an old spreadsheet may not expect
  // mail from the café, and Resend's plan caps sending at 100 a day, so a
  // large import can deliver only part. Sent in the background after the
  // import commits; every send is recorded in email_deliveries.
  sendInvites: z.boolean().optional().default(false),
});
export type CustomerImportInput = z.infer<typeof CustomerImportInput>;

export const CustomerImportRowError = z.object({
  // 1-based, counting the header as line 1, so it matches what the merchant
  // sees in their spreadsheet.
  line: z.number().int().positive(),
  reason: z.string(),
});
export type CustomerImportRowError = z.infer<typeof CustomerImportRowError>;

export const CustomerImportResult = z.object({
  dryRun: z.boolean(),
  // Which separator was detected — worth surfacing, since a misdetection is
  // the most likely cause of a file that "imports" as one giant column.
  delimiter: z.string(),
  totalRows: z.number().int().nonnegative(),
  created: z.number().int().nonnegative(),
  enrolled: z.number().int().nonnegative(),
  // Matched an existing customer by email or phone and were left alone.
  duplicates: z.number().int().nonnegative(),
  skipped: z.array(CustomerImportRowError),
  // Cards queued to be emailed to their customers (sendInvites), 0 otherwise.
  invitesQueued: z.number().int().nonnegative().optional(),
});
export type CustomerImportResult = z.infer<typeof CustomerImportResult>;

// ---------- RFM segments (Day 20) ----------
//
// Recency / Frequency / Monetary, reduced to something a café with 60
// customers can act on.
//
// Classic RFM scores each dimension into quintiles and crosses them into 125
// cells. That needs a population large enough for quintiles to mean anything;
// on 60 customers it produces buckets of 12 and invents precision. Perkstar
// ships 9 segments for the same reason it ships 100 templates — scale we do
// not have yet.
//
// So: threshold-based, six segments, each with an obvious next action. R and F
// decide the segment; M is reported alongside because "which of these is worth
// most" is the follow-up question, not part of the classification.

export const RfmThresholds = z.object({
  // "Came in recently" — within this many days.
  recentDays: z.number().int().positive().max(365),
  // Beyond this many days a customer is written off as lost.
  lapsedDays: z.number().int().positive().max(1095),
  // Visits that make someone a regular rather than an occasional.
  frequentVisits: z.number().int().positive().max(1000),
});
export type RfmThresholds = z.infer<typeof RfmThresholds>;

// Tuned for a café: monthly-ish visits, a quarter before you give up. A barber
// or a gym would want different numbers, which is why these are a parameter
// and not constants buried in a query.
export const DEFAULT_RFM_THRESHOLDS: RfmThresholds = {
  recentDays: 30,
  lapsedDays: 90,
  frequentVisits: 5,
};

/**
 * Classify one customer. Pure, so the API and the dashboard cannot drift on
 * what "at risk" means — the same reason the card renderer lives in shared.
 *
 * Order matters: lapsed is checked first, so someone who used to visit daily
 * but has not appeared in six months is `lost`, not `champions`.
 */
export function classifyRfm(
  daysSinceLastVisit: number,
  visits: number,
  thresholds: RfmThresholds = DEFAULT_RFM_THRESHOLDS
): RfmSegment {
  if (daysSinceLastVisit > thresholds.lapsedDays) return "lost";

  if (daysSinceLastVisit <= thresholds.recentDays) {
    if (visits >= thresholds.frequentVisits) return "champions";
    return visits >= 2 ? "promising" : "new";
  }

  // Quiet, but not yet written off. Whether that is worth chasing depends
  // entirely on whether they used to be a regular.
  return visits >= thresholds.frequentVisits ? "at_risk" : "sleeping";
}

export const RfmSegmentSummary = z.object({
  segment: RfmSegment,
  customers: z.number().int().nonnegative(),
  // Lifetime captured spend for the segment. Null-amount events are excluded,
  // same rule as everywhere else: a skipped prompt is not a zero sale.
  revenueCents: z.number().int().nonnegative(),
});
export type RfmSegmentSummary = z.infer<typeof RfmSegmentSummary>;

export const RfmOverview = z.object({
  thresholds: RfmThresholds,
  currencyCode: z.string().length(3),
  // Always all six, in a fixed order, so the UI renders a stable layout
  // instead of reflowing as buckets empty and fill.
  segments: z.array(RfmSegmentSummary),
  // Customers with at least one visit. Someone enrolled but never stamped has
  // no recency to measure and is deliberately not forced into a bucket.
  totalClassified: z.number().int().nonnegative(),
});
export type RfmOverview = z.infer<typeof RfmOverview>;

// ---------- Merchant branding (Day 21) ----------

export const MerchantBrandingInput = z.object({
  // Base64 image bytes, no data: prefix. The browser reads the file and posts
  // it as JSON — the api has no multipart handling and one upload endpoint
  // does not justify adding it, the same call made for CSV import.
  // Omit to leave the current logo alone; null to remove it.
  logoBase64: z.string().max(3_000_000).nullable().optional(),
  // The banner photo drawn behind the stamps on the wallet strip. Same
  // transport and limits as the logo; omit to keep it, null to remove it.
  bannerBase64: z.string().max(3_000_000).nullable().optional(),
  // The café's own stamp image, drawn inside each badge when chosen in step
  // 1. Same transport and limits as the logo.
  stampImageBase64: z.string().max(3_000_000).nullable().optional(),
  // Hex, validated here and again at render because it reaches a
  // customer-facing SVG. Sits below any saved card design in the precedence
  // chain — see pass-builder.ts.
  brandColor: z
    .string()
    .regex(/^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/, "use a hex colour like #14271C")
    .nullable()
    .optional(),
});
export type MerchantBrandingInput = z.infer<typeof MerchantBrandingInput>;

export const MerchantBranding = z.object({
  brandColor: z.string().nullable(),
  // Picked in setup step 1, or null if it never was (brandColor is then the
  // old '#000000' default, not a choice).
  stampIcon: z.enum(STAMP_CHOICES).nullable(),
  // From setup step 1 (merchants.business_type), or null for cafés created
  // before migration 020. Here so step 1 and the Card page can show the
  // saved choice.
  businessType: z.string().nullable(),
  // Public URL of the café's own stamp image, or null when none is uploaded.
  stampImageUrl: z.string().nullable(),
  // Public URL of the stored logo, cache-busted by content hash, or null when
  // the merchant has not uploaded one and passes fall back to the OnUsClub badge.
  logoUrl: z.string().nullable(),
  // Public URL of the banner photo, cache-busted by content hash, or null.
  bannerUrl: z.string().nullable(),
});
export type MerchantBranding = z.infer<typeof MerchantBranding>;

// ---------- Email delivery visibility (Day 25) ----------
//
// Until now a failed send was one `logger.error` line and nothing else. The
// scenario that matters: a café's customer says "I never got my card", and
// answering meant SSHing into the box to grep container logs.
//
// `status` has three values, not two. 'skipped' means no RESEND_API_KEY was
// configured so nothing was attempted — normal in local dev, and counting it
// as a failure would make every health figure meaningless.

export const EmailDeliveryStatus = z.enum(["sent", "failed", "skipped"]);
export type EmailDeliveryStatus = z.infer<typeof EmailDeliveryStatus>;

export const EmailDelivery = z.object({
  id: z.number().int(),
  kind: z.string(),
  toEmail: z.string(),
  subject: z.string(),
  status: EmailDeliveryStatus,
  error: z.string().nullable(),
  customerId: z.string().nullable(),
  cardId: z.string().nullable(),
  createdAt: z.string(),
});
export type EmailDelivery = z.infer<typeof EmailDelivery>;

export const EmailHealth = z.object({
  /** Window the counts cover. */
  windowDays: z.number().int().positive(),
  sent: z.number().int().nonnegative(),
  failed: z.number().int().nonnegative(),
  /**
   * Attempts that were never made because no mail provider is configured.
   * Reported separately so "nothing is sending" and "sending is broken" are
   * never conflated — they need completely different responses.
   */
  skipped: z.number().int().nonnegative(),
  /** Newest first, capped. Enough to see the pattern, not a log viewer. */
  recentFailures: z.array(EmailDelivery),
});
export type EmailHealth = z.infer<typeof EmailHealth>;

// ---------- AI spend (Day 28) ----------
//
// Platform-only. This is the first thing in the product that bills per click
// on a third-party API, so "what did it cost and who caused it" has to be
// answerable without a log grep. Never shown to merchants: they do not pay per
// draft, and a token count means nothing to a café owner.

export const AiDraftSpendMerchant = z.object({
  merchantId: z.string(),
  businessName: z.string(),
  calls: z.number().int().nonnegative(),
  inputTokens: z.number().int().nonnegative(),
  outputTokens: z.number().int().nonnegative(),
});
export type AiDraftSpendMerchant = z.infer<typeof AiDraftSpendMerchant>;

export const AiDraftSpend = z.object({
  windowDays: z.number().int().positive(),
  calls: z.number().int().nonnegative(),
  inputTokens: z.number().int().nonnegative(),
  outputTokens: z.number().int().nonnegative(),
  /**
   * Calls where every returned option failed validation. A sustained non-zero
   * number means the prompt has drifted out of agreement with the 60/200
   * character limits — tokens spent for nothing, which otherwise shows up only
   * as merchants quietly deciding the feature is useless.
   */
  emptyCalls: z.number().int().nonnegative(),
  /** Heaviest users first, capped. Who to talk to, not a full ledger. */
  topMerchants: z.array(AiDraftSpendMerchant),
});
export type AiDraftSpend = z.infer<typeof AiDraftSpend>;

// ---------- Google reviews (Day 27) ----------
//
// ⚠️ The ask, never a reward. Google's Fake Engagement policy prohibits
// incentivising reviews — loyalty points by name — and bans "review gating",
// i.e. asking only the customers who say they enjoyed it. Penalties land on
// the café's own listing. See packages/shared/src/reviews.ts.

export const MerchantReviewInput = z.object({
  /**
   * The link from "Ask for reviews" on the café's Google Business Profile, a
   * legacy `writereview?placeid=` URL, or a bare Place ID. Parsed and
   * host-checked server-side by `parseReviewLink`. Null clears it.
   */
  reviewLink: z.string().trim().max(500).nullable().optional(),
  /** Off by default — `merchants.google_reviews_enabled` has defaulted FALSE since 001. */
  enabled: z.boolean().optional(),
});
export type MerchantReviewInput = z.infer<typeof MerchantReviewInput>;

export const MerchantReviewSettings = z.object({
  enabled: z.boolean(),
  /** The normalised URL we would publish, or null if none is set. */
  reviewUrl: z.string().nullable(),
  /**
   * Tap-throughs in the last 30 days.
   *
   * The ONLY feedback signal available: Google never reports which reviews
   * came from us. The UI must not imply this is a review count.
   */
  clicksLast30Days: z.number().int().nonnegative(),
});
export type MerchantReviewSettings = z.infer<typeof MerchantReviewSettings>;

// ---------- Shop locations (Day 24) ----------
//
// Feeds the OS-level proximity trigger on both wallets: the pass surfaces on
// the lock screen near the shop, with no app and nothing running on our side.
//
// The `locations` table has existed since migration 001 and had no read or
// write path at all until now, which is why this needs no migration.

export const LocationInput = z
  .object({
    /** Shown on the lock screen via Apple's `relevantText`, so it is customer-facing. */
    name: z.string().trim().min(1).max(200),
    /** Display-only, for the merchant's own benefit. Neither wallet accepts an address. */
    address: z.string().trim().max(500).nullable().optional(),

    /**
     * A Google Maps link, or a raw "52.3676, 4.9041" pair. Parsed server-side
     * by `parseCoordinates`, which also resolves shortened Share links.
     *
     * Either supply this, or supply latitude + longitude directly. The
     * dashboard offers both: a paste box, and the two numbers it fills in,
     * which stay editable.
     */
    mapsUrl: z.string().trim().min(1).max(2000).optional(),
    latitude: z.number().optional(),
    longitude: z.number().optional(),
  })
  .refine(
    (v) =>
      v.mapsUrl !== undefined ||
      (v.latitude !== undefined && v.longitude !== undefined),
    "give either a Maps link or both coordinates"
  );
export type LocationInput = z.infer<typeof LocationInput>;

/** PATCH takes the same fields, all optional — coordinates still arrive as a pair. */
export const LocationPatch = z
  .object({
    name: z.string().trim().min(1).max(200).optional(),
    address: z.string().trim().max(500).nullable().optional(),
    mapsUrl: z.string().trim().min(1).max(2000).optional(),
    latitude: z.number().optional(),
    longitude: z.number().optional(),
  })
  .refine(
    (v) =>
      v.name !== undefined ||
      v.address !== undefined ||
      v.mapsUrl !== undefined ||
      (v.latitude !== undefined && v.longitude !== undefined),
    "nothing to change"
  )
  .refine(
    (v) =>
      v.mapsUrl !== undefined ||
      (v.latitude === undefined) === (v.longitude === undefined),
    "latitude and longitude must be changed together"
  );
export type LocationPatch = z.infer<typeof LocationPatch>;

export const ShopLocation = z.object({
  id: z.string(),
  name: z.string(),
  address: z.string().nullable(),
  latitude: z.number(),
  longitude: z.number(),
  createdAt: z.string(),
});
export type ShopLocation = z.infer<typeof ShopLocation>;

// ---------- Platform admin (Day 23) ----------
//
// The one surface that deliberately reads across tenants. Everything here is
// operator-facing; no café ever sees these shapes.
//
// Membership is a row in `platform_admins`, checked against the database on
// every request rather than carried in the JWT — see 012_platform_admin.sql.

export const AdminWhoami = z.object({
  userId: z.string(),
  email: z.string().email(),
  /** The admin's own merchant. Irrelevant to what they can reach; shown for orientation. */
  merchantId: z.string(),
});
export type AdminWhoami = z.infer<typeof AdminWhoami>;

/**
 * A stated reason, required on every admin write.
 *
 * No default and no optionality. An adjustment with no reason recorded is
 * indistinguishable from a mistake six months later, and the person who has
 * to tell a café owner why their customer's stamps moved is us.
 */
export const AdminReason = z.string().trim().min(3).max(500);

// ---------- Merchant health ----------
//
// There is deliberately no "profit" figure anywhere in the admin surface, and
// that is a decision rather than an omission. `card_events.amount_cents` is
// the café's own self-reported sale amount, it is sparse (NULL means staff
// skipped the prompt, which is not a €0 sale), and the system holds no
// cost-of-goods data at all. A number labelled "profit" built on that would
// be trusted.
//
// The questions behind "is this café doing well" are all answerable without
// inventing one:
//
//   "nobody is coming"            → days since the last event
//   "they signed up and stopped"  → cards enrolled that never transacted
//   "wallets aren't being used"   → share of cards with an actual pass saved
//   "are their numbers real"      → share of scans carrying a sale amount
//   "is the free coffee worth it" → captured sales per reward given
//
// So: flags, each with a stated threshold, rather than a score. A flag is a
// prompt to go look, not a verdict.

export const AdminHealthFlag = z.enum([
  // Too new to judge. Not a problem — suppresses every other flag so a café
  // that signed up yesterday doesn't show up as failing.
  "onboarding",
  // Never transacted at all. They have an account and possibly customers, but
  // nothing has ever been scanned. The most urgent thing on the list.
  "never_used",
  // Transacted once, then went quiet. Usually staff stopping rather than
  // customers stopping, which is a conversation we can have.
  "dormant",
  // People get signed up and never come back — or, more often, staff enrol at
  // the counter and then stop scanning.
  "dead_enrolments",
  // Cards exist but barely any are in a real wallet, so none of the
  // notifications or lock-screen presence we sell is actually reaching anyone.
  "low_wallet_adoption",
  // Scans rarely carry a sale amount, so this café's revenue and AOV figures —
  // on their dashboard and ours — mean very little.
  "low_capture",
  // None of the above.
  "healthy",
]);
export type AdminHealthFlag = z.infer<typeof AdminHealthFlag>;

/**
 * The thresholds behind each flag.
 *
 * Tuned for a café, which is a high-frequency business: three weeks of zero
 * scans in a coffee shop is a real signal, where in a hair salon it would be
 * routine. Exposed to the UI so the admin page can state the rule instead of
 * presenting the flags as self-evident — the same reason RFM thresholds are a
 * parameter rather than constants buried in a query.
 *
 * The minimum-card counts matter as much as the percentages: "1 of 2 cards has
 * a wallet pass" is not a 50% adoption problem, it is two customers.
 */
export const ADMIN_HEALTH_THRESHOLDS = {
  /** Younger than this, with little activity, is `onboarding` rather than broken. */
  onboardingDays: 14,
  /** Events below which a young account still counts as onboarding. */
  onboardingEvents: 5,
  /** Days of silence after which an account that once worked is `dormant`. */
  dormantDays: 21,
  /** A card must be at least this old before never-transacting counts against the café. */
  cardMaturityDays: 14,
  /** Mature cards needed before the dead-enrolment share is meaningful. */
  deadEnrolmentsMinCards: 10,
  /** Share of mature cards that never transacted, above which we flag. */
  deadEnrolmentsPct: 0.6,
  /** Cards needed before wallet adoption is meaningful. */
  walletMinCards: 10,
  /** Share of cards with a Google or Apple pass, below which we flag. */
  walletAdoptionPct: 0.4,
  /** Amount-eligible scans in the window needed before capture rate means anything. */
  captureMinEvents: 20,
  /** Share of those scans carrying a sale amount, below which we flag. */
  capturePct: 0.25,
  /** Window for activity, capture and revenue figures. */
  windowDays: 30,
} as const;

/**
 * Severity order, worst first. The list view sorts and badges by this, so a
 * café that is both dormant and badly configured surfaces as dormant — the
 * thing to act on.
 */
export const ADMIN_HEALTH_SEVERITY: readonly AdminHealthFlag[] = [
  "never_used",
  "dormant",
  "dead_enrolments",
  "low_wallet_adoption",
  "low_capture",
  "onboarding",
  "healthy",
] as const;

/** The one flag to show when there is room for one. Pure, so list and detail agree. */
export function primaryHealthFlag(flags: readonly AdminHealthFlag[]): AdminHealthFlag {
  for (const flag of ADMIN_HEALTH_SEVERITY) {
    if (flags.includes(flag)) return flag;
  }
  return "healthy";
}

export const AdminMerchantSummary = z.object({
  id: z.string(),
  businessName: z.string(),
  ownerEmail: z.string().email(),
  country: z.string(),
  currencyCode: z.string().length(3),
  status: z.enum(["active", "suspended", "trial"]),
  publicSlug: z.string().nullable(),
  createdAt: z.string(),
  trial: TrialStatus,
  isPremium: z.boolean(),
  cronsEnabled: z.boolean(),
  /** What this café agreed to pay per month. Null = not recorded; renders "—", never €0. */
  monthlyFeeCents: z.number().int().nonnegative().nullable(),

  programs: z.number().int().nonnegative(),
  staff: z.number().int().nonnegative(),
  customers: z.number().int().nonnegative(),
  cards: z.number().int().nonnegative(),

  /** Cards with a Google pass or an Apple registration. */
  walletCards: z.number().int().nonnegative(),
  googlePasses: z.number().int().nonnegative(),
  applePasses: z.number().int().nonnegative(),

  /** Cards older than cardMaturityDays that have never transacted. */
  deadEnrolments: z.number().int().nonnegative(),
  /** The denominator for that share — not every card, only the mature ones. */
  matureCards: z.number().int().nonnegative(),

  eventsTotal: z.number().int().nonnegative(),
  eventsWindow: z.number().int().nonnegative(),
  /** Scans in the window that could carry a sale amount (stamp / redeem / points_add). */
  capturableWindow: z.number().int().nonnegative(),
  /** How many of those actually did. */
  capturedWindow: z.number().int().nonnegative(),
  revenueCentsWindow: z.number().int().nonnegative(),
  revenueCentsTotal: z.number().int().nonnegative(),

  redemptionsWindow: z.number().int().nonnegative(),
  redemptionsTotal: z.number().int().nonnegative(),

  /**
   * Lifetime captured sales divided by rewards given away. The honest answer to
   * "is the free coffee paying for itself" — it says what arrived at the till
   * per reward handed over, and leaves the cost of the reward to the person
   * reading, who knows it and we don't.
   *
   * Null when nothing has been redeemed yet: there is no ratio, and 0 would
   * read as a terrible one.
   */
  salesPerRewardCents: z.number().int().nonnegative().nullable(),

  lastEventAt: z.string().nullable(),
  daysSinceLastEvent: z.number().int().nonnegative().nullable(),

  /** Every applicable flag. `primaryHealthFlag` picks the one to badge. */
  flags: z.array(AdminHealthFlag),
});
export type AdminMerchantSummary = z.infer<typeof AdminMerchantSummary>;

export const AdminMerchantList = z.object({
  thresholds: z.object({
    dormantDays: z.number().int(),
    windowDays: z.number().int(),
    cardMaturityDays: z.number().int(),
  }),
  merchants: z.array(AdminMerchantSummary),
});
export type AdminMerchantList = z.infer<typeof AdminMerchantList>;

export const AdminMerchantProgram = z.object({
  id: z.string(),
  name: z.string(),
  programType: z.string(),
  rewardText: z.string(),
  active: z.boolean(),
  cards: z.number().int().nonnegative(),
  createdAt: z.string(),
});
export type AdminMerchantProgram = z.infer<typeof AdminMerchantProgram>;

export const AdminMerchantStaff = z.object({
  id: z.string(),
  email: z.string(),
  name: z.string().nullable(),
  role: z.string(),
  createdAt: z.string(),
});
export type AdminMerchantStaff = z.infer<typeof AdminMerchantStaff>;

export const AdminMerchantDetail = z.object({
  merchant: AdminMerchantSummary,
  thresholds: z.object({
    dormantDays: z.number().int(),
    windowDays: z.number().int(),
    cardMaturityDays: z.number().int(),
  }),
  programs: z.array(AdminMerchantProgram),
  staff: z.array(AdminMerchantStaff),
  /** Customer mix, reusing the same classifier the café sees on its own analytics page. */
  segments: z.array(RfmSegmentSummary),
  /** Scans per day over the window, gap-filled, so a stall is visible as a flat line. */
  daily: z.array(z.object({ date: z.string(), events: z.number().int().nonnegative() })),
  recentEvents: z.array(
    z.object({
      id: z.number().int(),
      cardId: z.string(),
      customerName: z.string().nullable(),
      programName: z.string(),
      eventType: z.string(),
      amountCents: z.number().int().nullable(),
      createdAt: z.string(),
      /** Set on manual_adjust rows: who on our side did it. */
      note: z.string().nullable(),
    })
  ),
});
export type AdminMerchantDetail = z.infer<typeof AdminMerchantDetail>;

// ---------- Admin: customers and cards ----------
//
// The support view. When a café emails "my customer says their stamps
// disappeared", this is where that gets answered: find the person by name,
// email or phone across every café, and read the whole timeline.

/** One row in the cross-merchant customer search. */
export const AdminCustomerHit = z.object({
  id: z.string(),
  merchantId: z.string(),
  merchantName: z.string(),
  name: z.string().nullable(),
  email: z.string().nullable(),
  phone: z.string().nullable(),
  createdAt: z.string(),
  cards: z.number().int().nonnegative(),
  visits: z.number().int().nonnegative(),
  lastVisitAt: z.string().nullable(),
});
export type AdminCustomerHit = z.infer<typeof AdminCustomerHit>;

export const AdminCustomerSearch = z.object({
  query: z.string(),
  /** Capped; `truncated` says so rather than silently showing the first N. */
  customers: z.array(AdminCustomerHit),
  truncated: z.boolean(),
});
export type AdminCustomerSearch = z.infer<typeof AdminCustomerSearch>;

export const AdminCustomerCard = z.object({
  id: z.string(),
  programId: z.string(),
  programName: z.string(),
  programType: z.string(),
  rewardText: z.string(),
  status: z.string(),
  /** Rendered as text by the api, which knows the program type. */
  balanceLabel: z.string(),
  qrToken: z.string(),
  hasGooglePass: z.boolean(),
  appleRegistrations: z.number().int().nonnegative(),
  createdAt: z.string(),
  lastEventAt: z.string().nullable(),
});
export type AdminCustomerCard = z.infer<typeof AdminCustomerCard>;

export const AdminCustomerDetail = z.object({
  customer: AdminCustomerHit,
  cards: z.array(AdminCustomerCard),
  /** Every event across all of this customer's cards, newest first. */
  events: z.array(
    z.object({
      id: z.number().int(),
      cardId: z.string(),
      programName: z.string(),
      eventType: z.string(),
      amountCents: z.number().int().nullable(),
      note: z.string().nullable(),
      /** Who did it, when we know. Set for staff scans and for our own adjustments. */
      actorEmail: z.string().nullable(),
      createdAt: z.string(),
    })
  ),
  /**
   * The same person at other cafés, matched on email or phone.
   *
   * A hint, not an identity merge: `customers` is per-merchant by design and
   * joining them would mean one café's correction could alter another's
   * records. Shown because "this person is also a regular at Café B" is
   * genuinely useful context when answering a support question.
   */
  alsoMemberAt: z.array(
    z.object({ merchantId: z.string(), merchantName: z.string(), customerId: z.string() })
  ),
});
export type AdminCustomerDetail = z.infer<typeof AdminCustomerDetail>;

export const AdminCardView = z.object({
  merchantId: z.string(),
  merchantName: z.string(),
  customerId: z.string(),
  detail: CardDetail,
  /**
   * ⚠️ The authoritative points balance, summed from `points_batches`. Null
   * for stamp cards.
   *
   * `detail.card.cardState.points_current` is a *cache* of this sum, written
   * back on each transaction. Showing that column as the balance here would
   * mean displaying a drifted value as fact — on the one screen used to answer
   * "my customer says their points are wrong". So the ledger is returned
   * separately and the UI renders it instead.
   */
  pointsBalance: z.number().int().nonnegative().nullable(),
  /**
   * True when the cached column disagrees with the ledger.
   *
   * Surfaced rather than silently corrected: a drift means something wrote
   * `card_state` without going through the batch ledger, and the admin card
   * view is the right place to find out.
   */
  pointsCacheStale: z.boolean(),
});
export type AdminCardView = z.infer<typeof AdminCardView>;

/**
 * Body for POST /v1/admin/cards/:id/adjust.
 *
 * A DELTA, not a target. "Set this to 7" invites a lost update: the operator
 * reads 5 on a page rendered a minute ago, the café stamps twice, and "set to
 * 7" silently discards those two stamps. A delta composes with whatever else
 * happened in between.
 *
 * `reason` has no default and is not optional — see AdminReason.
 */
export const AdminAdjustInput = z.object({
  delta: z.number().int().refine((n) => n !== 0, "delta cannot be zero"),
  reason: AdminReason,
});
export type AdminAdjustInput = z.infer<typeof AdminAdjustInput>;

export const AdminAdjustResult = z.object({
  unit: z.enum(["stamps", "points"]),
  before: z.number().int().nonnegative(),
  after: z.number().int().nonnegative(),
  detail: CardDetail,
});
export type AdminAdjustResult = z.infer<typeof AdminAdjustResult>;

// ---------- Admin: merchant controls and the audit trail ----------

/**
 * Body for PATCH /v1/admin/merchants/:id.
 *
 * Every field optional, at least one required, and `reason` always. Only the
 * levers a support conversation actually needs — notably NOT the program
 * rules or card design (that would change the deal for customers already
 * holding a card), customer PII (GDPR-shaped, and a different workflow), or
 * `ownerEmail` (globally unique across two tables — a small feature with a
 * two-table invariant).
 */
export const AdminMerchantPatch = z
  .object({
    businessName: z.string().trim().min(1).max(200).optional(),
    status: z.enum(["active", "suspended", "trial"]).optional(),
    isPremium: z.boolean().optional(),
    cronsEnabled: z.boolean().optional(),
    /**
     * ISO date, or null to take the merchant off the trial clock entirely.
     *
     * Bounded at 2038 because `merchants.trial_ends_at` is a MySQL TIMESTAMP,
     * whose range ends on 2038-01-19. Without this bound a mistyped year
     * reaches the database and comes back as an opaque 500 — the operator
     * deserves to be told it is the date that is wrong. Irrelevant to real
     * trials; entirely relevant to typos.
     */
    trialEndsAt: z
      .string()
      .datetime()
      .refine(
        (s) => new Date(s).getTime() < Date.UTC(2038, 0, 1),
        "that date is too far in the future — use something before 2038"
      )
      .nullable()
      .optional(),
    /** Integer cents, or null for "not recorded" — never 0 to mean unknown. */
    monthlyFeeCents: z.number().int().nonnegative().max(1_000_000).nullable().optional(),
    reason: AdminReason,
  })
  .refine(
    (v) =>
      v.businessName !== undefined ||
      v.status !== undefined ||
      v.isPremium !== undefined ||
      v.cronsEnabled !== undefined ||
      v.trialEndsAt !== undefined ||
      v.monthlyFeeCents !== undefined,
    "nothing to change"
  );
export type AdminMerchantPatch = z.infer<typeof AdminMerchantPatch>;

export const AdminPasswordResetInput = z.object({ reason: AdminReason });
export type AdminPasswordResetInput = z.infer<typeof AdminPasswordResetInput>;

export const AdminPasswordResetResult = z.object({
  /** Who the link was sent to. */
  sentTo: z.string().email(),
  /**
   * The link itself, returned in development only — the same affordance the
   * ordinary forgot-password flow has, and for the same reason: Resend is
   * still in test mode and only delivers to one address.
   */
  devResetLink: z.string().optional(),
});
export type AdminPasswordResetResult = z.infer<typeof AdminPasswordResetResult>;

export const AdminAuditEntry = z.object({
  id: z.number().int(),
  actorEmail: z.string(),
  action: z.string(),
  merchantId: z.string().nullable(),
  /** Resolved at read time; null when the café has since been deleted. */
  merchantName: z.string().nullable(),
  targetType: z.string().nullable(),
  targetId: z.string().nullable(),
  reason: z.string(),
  before: z.unknown(),
  after: z.unknown(),
  createdAt: z.string(),
});
export type AdminAuditEntry = z.infer<typeof AdminAuditEntry>;

export const AdminAuditLog = z.object({
  entries: z.array(AdminAuditEntry),
  truncated: z.boolean(),
});
export type AdminAuditLog = z.infer<typeof AdminAuditLog>;

export const AdminPlatformMetrics = z.object({
  merchants: z.object({
    total: z.number().int().nonnegative(),
    active: z.number().int().nonnegative(),
    trial: z.number().int().nonnegative(),
    suspended: z.number().int().nonnegative(),
    /** Trials expiring within 7 days — the only time-sensitive number here. */
    trialsEndingSoon: z.number().int().nonnegative(),
  }),
  /**
   * Summed `monthly_fee_cents` across merchants that are not suspended.
   *
   * `feeUnset` is reported alongside on purpose: with no billing integration
   * (Stripe is deferred) this total is only as complete as what has been typed
   * in, and a bare number would read as the whole picture.
   */
  revenue: z.object({
    mrrCents: z.number().int().nonnegative(),
    feeSet: z.number().int().nonnegative(),
    feeUnset: z.number().int().nonnegative(),
  }),
  usage: z.object({
    customers: z.number().int().nonnegative(),
    cards: z.number().int().nonnegative(),
    walletCards: z.number().int().nonnegative(),
    googlePasses: z.number().int().nonnegative(),
    applePasses: z.number().int().nonnegative(),
    eventsWindow: z.number().int().nonnegative(),
    eventsTotal: z.number().int().nonnegative(),
    /** Customer-attributed sales across the platform, for scale — not our revenue. */
    merchantRevenueCentsWindow: z.number().int().nonnegative(),
  }),
  /** How many cafés sit under each flag. The "who needs attention" count. */
  health: z.array(z.object({ flag: AdminHealthFlag, merchants: z.number().int().nonnegative() })),
  /** Merchant signups per ISO week, oldest first. */
  signupsByWeek: z.array(
    z.object({ weekStart: z.string(), merchants: z.number().int().nonnegative() })
  ),
});
export type AdminPlatformMetrics = z.infer<typeof AdminPlatformMetrics>;
