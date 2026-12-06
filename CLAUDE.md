# OnUsClub — Project Context

This file is the canonical context for Claude Code sessions on this repo. Keep it tight and accurate.

## What we're building

Multi-tenant SaaS for **digital loyalty cards** for cafés, salons, and similar SMBs.

- **Shipped**: stamp cards + points cards, on both Google Wallet and Apple Wallet.
- **Later**: memberships (pairs with Stripe billing). Multipass / discount / cashback / gift / coupon are deliberately **not** planned as separate types — the stamp + points engines already cover those use cases; see PERKSTAR_ANALYSIS.md.
- The DB schema is polymorphic (`loyalty_programs.program_type` + `config_json`, `loyalty_cards.card_state` JSON) so adding card types does not require a schema rewrite. Day 14 proved this: adding points needed zero DDL on existing tables.

## Positioning

**[COMPETITORS.md](./COMPETITORS.md)** is the map — ~35 companies in five tiers, with
what has been analysed and what has not. **[PERKSTAR_ANALYSIS.md](./PERKSTAR_ANALYSIS.md)**
is the one proper tear-down (18 screenshots from a paid sandbox).

This file used to name only **Perkstar** (UK) and **Tap2** (NL). Two corrections from the
2026-10-18 sweep:

- **Tap2 is real and is the closest competitor found.** `tap2.ai` / "Tap2Loyal", based in
  **Maastricht**, wallet-native with no customer app, stamps + points + event cards, works
  with any POS. They also publish *"Apps vs klantenkaarten: waarom eenvoud altijd wint"* —
  our exact positioning, in Dutch, already. **"No app to download" is the price of entry
  here, not a differentiator.** Against Tap2 we differentiate on depth (points expiry,
  card design, RFM, deliverability) and the Google reviews loop.
- **Piggy** (NL) **and Joyn** (BE) were missing entirely. **Both require a customer app**,
  so neither is a direct competitor by the axis below. And **Piggy is not competing for
  our customer at all**: $79–$849/month, "for brands getting started with loyalty", with a
  suite spanning CRM, email, SMS, gift cards, vouchers and employee loyalty. Joyn is
  €17/€51/€68 and app-based. At €30/month wallet-native we sit between Joyn's Lite and
  Connect and well under Piggy — a defensible spot for a single café. **Tap2 is the one to
  worry about, not Piggy.**

**The classification axis** (and the reason the list is sorted this way): **if the
customer must download an app, it is not a direct competitor** — our whole promise is that
they do not. Still tear those companies down; the model difference says nothing about
their dashboard, analytics or merchant tooling. Just do not read their user numbers as a
scoreboard: those members came through a consumer app, a channel we deliberately do not
build.

We win on: **Netherlands-first**, SMB-friendly UX, transparent pricing, and asking for
Google reviews at the moment a reward is claimed.

⚠️ That last one is **the ask, never a reward**. Google's Fake Engagement policy
prohibits incentivising reviews — naming loyalty points — and bans "review gating"
(asking only the customers who say they enjoyed it). Penalties land on the *café's*
listing. Anyone adding a reward or a sentiment filter is breaking the feature, not
extending it. See `packages/shared/src/reviews.ts`.

## Stack (decided — do not drift)

- **Monorepo**: pnpm workspaces.
- **apps/api**: Node 20 + Express + TypeScript (`"type": "module"`, strict TS). mysql2/promise, jsonwebtoken, google-auth-library, zod, pino.
- **apps/web**: Next.js 14 App Router + TypeScript + Tailwind + NextAuth (email magic link).
- **packages/shared**: shared TypeScript types (program configs, card state shapes, event types).
- **DB**: MySQL 8.
- **Containers**: Docker + docker-compose, both for local dev and VPS deployment.
- **Routing in prod**: Traefik (already running on the VPS — we do not add Caddy/Nginx).

## Ports

| Service | Local | Prod |
|---|---|---|
| api | 4000 | internal (Traefik) |
| web | 3001 | internal (Traefik) |
| mysql | 3306 | internal only |

`apps/web` is on **3001 locally** because the VPS already binds host port 3000 to Metabase. Never publish port 3000 from this project.

## Deployment target (Hostinger VPS)

Already running on the box:

- **Traefik** in Docker, on ports 80/443, network `n8n_default`. Cert resolver name is `mytlschallenge` (Let's Encrypt, TLS-ALPN).
- **n8n** at `n8n.sippzy.com`.
- **Metabase** on host port 3000.

Subdomains pointed at the VPS:

- `api.onusclub.com` → Node API (primary)
- `app.onusclub.com` → Next.js dashboard + customer landing pages (primary)
- ~~`api.sippzy.com` / `app.sippzy.com`~~ — legacy routers **removed 2026-10-05**; the DNS was already gone. See the status section below.
- `onusclub.com` + `www` → Netlify marketing site (separate repo, not in this monorepo)

In `docker-compose.prod.yml`:

- All OnUsClub services join the external `n8n_default` network so Traefik can reach them.
- One router per service, on `DOMAIN_API` / `DOMAIN_WEB`. The `DOMAIN_*_LEGACY` pair is gone.
- We do **not** publish api/web ports to the host (Traefik handles ingress).
- MySQL has no published port and is reachable only on the project-internal Docker network.
- Traefik labels use `certresolver=mytlschallenge`.

### How to deploy

**[DEPLOY.md](./DEPLOY.md) is the canonical runbook.** Day-to-day it is:

```bash
ssh root@api.onusclub.com
cd /docker/stampdeck
git pull
docker compose -f docker-compose.prod.yml up -d --build
# only if the new commit added a migration:
docker compose -f docker-compose.prod.yml exec api node dist/db/migrate.js
```

Traefik picks up the labels and routes automatically. Note the migration runs the
**compiled** `dist/db/migrate.js` — `pnpm db:migrate` is dev-image only and will fail
in prod.

The Google Wallet service-account key already lives at `/docker/stampdeck/secrets/wallet-sa.json` on the VPS (chmod 600) and is mounted into the api container at `/secrets/wallet-sa.json`. **Never** put the key in the repo.

## Google Wallet

- **Issuer ID**: `3388000000023208694` — console account `BCR2DN6D5KYJPGBL` ("On Us Club"), on the **Netherlands** payments profile `4896-3145-4976`. Live in prod since 2026-10-01.
- **Service account email**: `wallet-issuer@sippzy-wallet.iam.gserviceaccount.com`
- **Key path (VPS)**: `/docker/stampdeck/secrets/wallet-sa.json` (mounted into api container as `/secrets/wallet-sa.json`)
- **Env vars** the api reads: `GOOGLE_WALLET_ISSUER_ID`, `GOOGLE_WALLET_SA_KEY_PATH`
- Fully integrated since Day 4 (`apps/api/src/wallet/`). Apple Wallet lives in `apps/api/src/wallet-apple/`.
- ✅ **PRODUCTION APPROVED 2026-10-02.** Out of demo mode — any Google account can save a pass, not just allowlisted testers. Google confirmed against issuer `3388000000023208694` / merchant `BCR2DN6D5KYJPGBL`, region NL. No code change was needed: the LoyaltyClass, LoyaltyObject and save-to-Wallet JWT flow have worked since Day 4.

### The old issuer, and the one thing that must not be deleted

The original issuer `3388000000023150410` (console `BCR2DN5TV76KB735`) is **retired**. It was bound to an **India** payments profile (`2385-6594-2270`) whose country can never be changed, and that profile makes PAN/GSTIN mandatory — which a Dutch eenmanszaak cannot supply, permanently blocking publishing access. Google support confirmed they will not re-associate an issuer; the supported fix is a new business profile. Google has been asked to disable the old merchant account.

🚨 **`2385-6594-2270` must NOT be disabled.** It is the *organization profile for Google Cloud*, attached to the GCP project `sippzy-wallet` that hosts the service account above — the one still signing every pass on the **new** issuer. Disabling it could take out the signing identity. Only the merchant account `BCR2DN5TV76KB735` is safe to disable.

Switching issuers is an env-var change, never a code change — `GOOGLE_WALLET_ISSUER_ID` is not hardcoded anywhere. But see `objectOnCurrentIssuer()` in `wallet/state.ts`: stored `google_wallet_object_id` values embed the issuer, so a stale one must be treated as absent or pre-existing cards silently stop syncing.

## Schema

See `apps/api/src/db/migrations/` — the numbered SQL files are the single source of truth, `001_initial.sql` through `019_merchant_deletion.sql`. Core tables: `merchants`, `locations`, `loyalty_programs`, `customers`, `loyalty_cards`, `card_events`, `staff_users`, `auth_tokens`; later migrations add `broadcasts`, `sweep_runs`, `message_deliveries`, `apple_pass_registrations`, `points_batches`, `leads`, `merchant_assets`, `platform_admins`, `admin_audit_log`,
`email_deliveries`, `ai_drafts`, `customer_blocks`, `deleted_merchants`, `platform_settings`.

🚨 **Four tables deliberately have NO foreign key to `merchants`**, and the cascade must
never be allowed to reach them: `admin_audit_log` (a cascade here would delete the record
of a deletion), `customer_blocks` (a block must outlive every café that knew the person),
`email_deliveries` ("did my customer get their card?" outlives the account) and
`ai_drafts` (a bill does not disappear because the café did). Adding a FK to any of them
would, on the next café deletion, **silently lift every block that café held**.

⚠️ **Append new `card_events.event_type` values at the END of the ENUM.** MySQL 8 does an
in-place ALTER for an appended value and a full table rebuild for one inserted mid-list —
on the biggest table in the product, on the scan hot path.

🚨 **Never store a URL built from `BASE_URL_API`.** `merchants.logo_url` did exactly
that — frozen at upload time — and migration `017` dropped it. A stored URL goes stale
the moment a domain changes, and in production that is **silent**: Google fetches
`programLogo` server-side and caches it *by URI*, so café logos stop updating with
nothing erroring anywhere. The EU VPS migration would have hit every merchant at once.
Logo URLs are now derived on every read from `merchant_assets.version` in
`apps/api/src/merchants/logo.ts`, and a CI grep fails on any new `logo_url` reference.
The same rule applies to any future asset URL.

⚠️ **`loyalty_cards.card_state.points_current` is a CACHE, not the ledger.** The
authoritative points balance is `SUM(points_batches.points_remaining)` over non-expired
batches, which `computePointsBalance` recomputes on every write. Anything that changes a
points balance must go through the batch rows; writing `card_state` directly displays
correctly, updates the wallet pass, and is then silently reverted by the next real
transaction. See `applyManualAdjust` in `apps/api/src/cards/operations.ts`.

Polymorphism is in two JSON columns:

- `loyalty_programs.config_json` — type-specific rules (e.g. stamp cards: `{ stamps_required }`; points: `{ points_per_currency, expiry }`).
- `loyalty_cards.card_state` — type-specific state (e.g. stamp cards: `{ stamps_current, total_lifetime, rewards_redeemed }`).

When adding a new `program_type`, define its config + state shapes in `packages/shared` first, then handle it in api business logic. No schema migration needed for new types.

## Conventions

- Strict TypeScript everywhere. No `any` in checked-in code.
- `pnpm --filter @onusclub/api run typecheck` uses **`tsconfig.scripts.json`**, which covers
  `scripts/` as well as `src/`. The build still uses `tsconfig.json` (it needs
  `rootDir: src`). Before 2026-10-05 the smoke scripts were not typechecked at all, and six
  real errors had accumulated in them.
- API uses **ESM** (`"type": "module"`); imports use `.js` extensions in compiled output.
- Env validated with zod at startup; the api fails fast if required vars are missing.
- Secrets only via env vars or mounted files — never committed.
- All tenant-scoped queries must filter by `merchant_id`. Not enforced by a mechanism — an
  audit found a query wrapper would be high-friction and mostly redundant — but **proven**
  behaviourally by the cross-tenant isolation suite in `apps/api/scripts/smoke.ts`. Every
  new `:id`-taking endpoint needs a case added there.
- **The one deliberate exception is `apps/api/src/routes/admin/` and
  `apps/api/src/admin/`**, which read across tenants on purpose. That is why they are their
  own directories: "where is tenant scoping bypassed?" should be answerable with `ls`.
  Authorization is applied once, to the `/v1/admin` mount in `index.ts`, not per route —
  see `docs/admin/README.md`.

## Status — Day 32 (current)

**Deployed live at `api.onusclub.com` + `app.onusclub.com`**, from branch **`main`**.

✅ **Production is up to date.** Deployed and verified 2026-11-24 (Day 32, UI/UX pass
from a real café owner's testing): no new migrations, `verify-deploy.sh` **24/24**, no
errors in the api log after the restart, `/dashboard/setup` live and the public enrol
page rendering the new day/month/year birthday control. Pre-deploy dump at
`/docker/stampdeck/backups/pre-ux-*.sql`.

✅ Deployed and verified 2026-11-12: all **19** migrations
applied (`migrate.js` reported `applied: 0` on a second run), `verify-deploy.sh`
**24/24**, no errors in the api log after the restart, and the three new admin routes
answer 401 rather than 404 so they are mounted and gated. Pre-deploy `mysqldump`s are at
`/docker/stampdeck/backups/pre-stage1-*.sql` and `pre-day31-*.sql`.

✅ Verified 2026-10-18 after Day 30: all 17 migrations applied, `verify-deploy.sh` 22/22.
A pre-deploy `mysqldump` is at `/docker/stampdeck/backups/pre-day30-*.sql` because `017`
drops a column.

✅ Last verified 2026-10-17 after deploying Day 28: all 15 migrations applied at that
point (`migrate.js` reported `applied: 0` on a second run, `verify-deploy.sh` 20/20), no
errors in the api log after the restart. Earlier verification on 2026-10-08 covered
security headers on both apps, rate limiting against the live API, and the Monday digest
reaching a real third-party inbox.

⚠️ **One feature is deployed but switched OFF in production, by design.** Both answer
503 and render no button when their variable is absent, and the api boots normally. The
503 is the designed state, not a bug — do not chase it.

| Feature | Variable | Why it is off |
|---|---|---|
| AI campaign drafts | `ANTHROPIC_API_KEY` | Pay-as-you-go against *our* account at ~1–2c per press. Deferred until a paying café asks. |

✅ **Sign in with Google is LIVE** as of 2026-10-18 — client id configured on the box,
`/v1/auth/google` answers 401 to a junk token (not 503), and the button renders on
`/login`, `/signup` and `/m/[slug]`.

Turning either on is one env line in `/docker/stampdeck/.env` plus a container restart —
never a code change. Run `grep -P '[^\x00-\x7F]' .env` afterwards; macOS substitutes
curly quotes on paste.

The migration runner is idempotent and skips what is already in `_migrations`, so running
it after every deploy is free. Note it is the **compiled** `dist/db/migrate.js` —
`pnpm db:migrate` is dev-image only and will fail in prod.

**Branching**: `main` is the trunk — branch from it, merge back into it, deploy it. It was created on 2026-09-25; before that the repo had no trunk, just 16 unmerged `day-*` branches with `origin/HEAD` pointing at `day-1-skeleton` (which predates auth). Every legacy branch was verified to be an ancestor of `main` before the cut, so they hold nothing unique.

The legacy `sippzy.com` Traefik routers were **removed on 2026-10-05**. `api.sippzy.com`
and `app.sippzy.com` had stopped resolving in DNS (verified against the system resolver,
`1.1.1.1` and `8.8.8.8` on 2026-09-17), so a router naming them could never receive a
request. Any Apple pass saved before the Day 13 cutover has `webServiceURL` baked in
pointing at `api.sippzy.com` and had already frozen when the DNS went — restoring the
records would have revived those passes, but every merchant in production is test data, so
there was none worth saving. Reasoning is recorded at the top of `docker-compose.prod.yml`.

What works end-to-end:

- ✅ Owner signup/login with password (bcrypt), forgot/reset password flow
- ✅ Multi-tenant with auto-generated public slug per merchant
- ✅ **Two program types**: stamp cards, and points cards with per-batch FIFO expiry (Day 14)
- ✅ **Google Wallet**: per-merchant LoyaltyClass, per-card LoyaltyObject, save-to-Wallet JWT, live state PATCH on every stamp/redeem, lifecycle push notifications
- ✅ **Apple Wallet**: signed `.pkpass`, Apple Web Service endpoints, live in-place updates via APNs push (Days 11-12)
- ✅ Public QR-driven customer self-signup (`/m/[slug]`) + customer card view (`/c/[qrToken]`)
- ✅ QR scanner UI (`html5-qrcode`) with state-machine feedback, incl. the points `needs_amount` step
- ✅ **Revenue capture** (Day 15): optional sale amount at scan / on manual buttons → `card_events.amount_cents` → revenue, AOV, and a real activity feed on the Overview page
- ✅ Async broadcasts with audience filters + live progress polling
- ✅ Cron sweeps: expiry 03:00, points-expiry 04:00, birthday 08:00, inactivity 10:00 daily,
  plus the merchant digest Mondays 08:00 (all Europe/Amsterdam)
- ✅ Per-card delivery audit (broadcasts + sweeps) with manual retry
- ✅ **Campaigns are free** (2026-12): broadcasts, AI drafts and the automatic birthday /
  "we miss you" messages no longer check `is_premium` (the column stays, admin-only, as the
  hook if billing returns). `crons_enabled` is the one switch for automatic messages.
  ⚠️ Migration `022` turned them OFF for every café that was not premium, so dropping the
  premium gate did not suddenly start pushing to customers whose café never chose it.
- ✅ Staff/team accounts (`/dashboard/team`, owner-only CRUD)
- ✅ Eight test layers, all gated in CI on every PR: `pnpm smoke` (API black-box, includes
  the cross-tenant isolation section), `pnpm smoke:admin` (needs `DATABASE_URL`, because
  granting platform admin is SQL-only), `pnpm e2e` (Playwright, in `e2e/`, browser flows
  only — it deliberately does not re-test the API; **`tests/admin.spec.ts` also needs
  `DATABASE_URL`** for the same reason, and three tests fail without it), plus four
  pure-assertion scripts for integrations that **cannot be exercised for free**:
  `pnpm check:wallet` (the Google Wallet class payload — classes are permanent and
  undeletable), `pnpm check:drafts` (the AI draft prompt + response validation — every
  call costs money), `pnpm check:google` (the Google auth contracts — a real ID token
  needs a browser signing in) and `pnpm check:blocks` (identifier normalisation and
  hashing — a wrong hash cannot be un-widened once a block is written) and
  `pnpm check:messages` (wallet notification copy — 🚨 Apple **ignores** a
  `changeMessage` without `%@` and shows its own flat text instead, a silent downgrade
  only a real phone receiving a real push could ever reveal). ⚠️
  `check:wallet` imports `config.ts` so it needs the api's env and runs in the smoke job;
  the other four need nothing and run in the typecheck job — which is why the pure halves
  live in their own files (`ai/prompt.ts`, `customers/block-hash.ts`). ⚠️ The QR scanner
  is **not** covered: it is camera-only with no manual-entry fallback, so a test would
  really be testing `html5-qrcode`. See `playwright.config.ts`.
- ✅ **Card design system** (Day 16): shared SVG renderer, per-program design editor in
  `/dashboard/card-builder`, Apple Wallet `strip.png` artwork. See `docs/card-design/README.md`.
  Deployed and **verified on a physical iPhone 2026-09-18**.
- ✅ **Resend delivery CONFIRMED 2026-10-08.** This carried a "likely-but-unconfirmed"
  caveat for weeks because nobody had watched a message actually land. One has: the weekly
  digest fired on Mon 2026-10-05 at 06:00 UTC (08:00 Amsterdam, as scheduled) from
  `noreply@send.onusclub.com` and arrived in a third-party Gmail inbox, rendered correctly
  and not in spam. `email_deliveries` recorded it as `sent`. Real customer email works.
  Resend Pro (ROADMAP item 4) is still the fix for the 100/day cap, which is a separate
  question from whether delivery works at all.
- ✅ **Analytics page** (Day 17): trends, busiest hours, new-vs-returning, top members.
  Charts are hand-rolled inline SVG so the page ships zero client JS. Day/hour bucketing
  is converted to the merchant's timezone **in Node via `Intl`**, not in SQL — see the
  Day 17 ROADMAP entry for why `CONVERT_TZ` and fixed offsets were both rejected.
- ✅ **Merchant branding** (Day 21): `/dashboard/settings` writes `brand_color` and the
  merchant's own logo, which until now had no write path at all. Logos are stored as a
  BLOB in `merchant_assets` rather than on disk — it travels with `mysqldump` instead of
  becoming a second thing to migrate — and served from a public, content-hashed URL
  because Google fetches `programLogo` server-side and caches it by URI.
- ✅ **Google reviews** (Day 27): the café pastes its Business Profile review link on
  `/dashboard/settings`; customers see a one-tap ask on their own card for 14 days after
  each reward, and taps are counted so the merchant can tell it works — Google never
  reports which reviews came from where. ⚠️ **No reward, no sentiment gating**, both
  banned by Google with the penalty on the café's listing. `review_click` is deliberately
  **absent from `TXN_TYPES`**: a tap is not a visit, and counting it would inflate health
  flags and the weekly digest. Closes a positioning claim that had no product behind it —
  `google_place_id` and `google_reviews_enabled` had been unread columns since 001.
- ✅ **Card template gallery** (Day 26): 24 presets in `packages/shared/src/card-templates.ts`,
  browsable at the top of `/dashboard/card-builder`. No artwork needed — a preset is JSON
  over the 10 existing tintable icons; only the tiled motifs would need an illustrator.
  Applying one changes editor state only, and never overwrites custom labels.
- ✅ **Security review** (Day 26): rate limiting, security headers, `JWT_SECRET` minimum
  raised 8 → 32, Dependabot. Full write-up incl. what was checked and found clean in
  **[docs/security-review.md](./docs/security-review.md)**. ⚠️ Two things to know: the api
  must see the **real** client address, so any Next route handler acting for a browser has
  to pass `clientIp: forwardedFor(req)` to `apiFetch` — without it the whole platform
  shares one rate-limit bucket; and `JWT_SECRET` under 32 chars now refuses to boot.
- ✅ **Onboarding checklist** (Day 25): four derived steps at the top of Overview, replacing
  a "No programs yet" panel that sat below the stat cards. Steps come from real state, never
  a stored flag — see `onboarding-checklist.tsx` for why that matters.
- ✅ **Email delivery visibility + weekly digest** (Day 25): `email_deliveries` records
  every send, written from inside `sendEmail` so no caller can forget. Three states —
  `skipped` means no provider configured and must never be counted as a failure. Surfaced
  on the merchant Overview (only when something failed), Settings, the card page, and
  `/admin`. Plus a Monday-morning digest to each café, idempotent via `email_deliveries`
  rather than a new table.
- ✅ **Proximity notifications** (Day 24): shop locations on `/dashboard/settings`, up to
  10 per café, feeding the OS-level geofence on both wallets — the pass surfaces on the
  lock screen near the shop with nothing running on our side. Coordinates come from a
  pasted Google Maps link or typed in; no geocoding API. ⚠️ Google's
  `LoyaltyClass.locations` is **deprecated and silently never fires** — the working field
  is `merchantLocations`, and anything added to `buildLoyaltyClass` must also be added to
  `classBrandingDiffers` or it reaches new classes only. `pnpm check:wallet` guards both.
- ✅ **Master admin dashboard** (Day 23): `/admin` — every café in one place with health
  flags, cross-merchant customer search and timelines, balance corrections, account
  controls and an append-only audit log. **[docs/admin/README.md](./docs/admin/README.md)**
  is the reference, including the grant SQL. Three things to know before touching it:
  access is a row in `platform_admins` checked per-request and never cached (not a JWT
  role, so revocation is instant); there is no "profit" figure anywhere and that is
  deliberate; and every balance adjustment is visible to the café on **their own**
  dashboard, with the reason — don't remove that.
- ✅ **Google reviews — the ask, not the reward** (Day 27): the review link the merchant
  already has, surfaced on their customer's card for 14 days after a redemption, with
  taps counted via `review_click`. 🚨 **Never add a reward for reviewing.** Google's Fake
  Engagement policy names loyalty points explicitly and the penalty lands on the
  **café's** listing. Sentiment gating ("did you enjoy it?") is banned separately.
- ✅ **AI campaign drafts** (Day 28): `POST /v1/broadcasts/drafts` → three options for the
  broadcast composer, Dutch by default. **The first LLM call in the codebase.** Five
  things to know before touching `apps/api/src/ai/`:
  - **Claude drafts, it never sends.** The endpoint cannot create a broadcast; applying a
    draft only fills the two composer inputs. Keep it that way.
  - Every option is re-validated against `CampaignDraft`, which shares
    `BROADCAST_HEADER_MAX` / `BROADCAST_BODY_MAX` with `BroadcastCreateInput`. An
    over-long draft is **dropped, never trimmed** — a body cut mid-sentence is worse than
    two options, and trimming would hide prompt drift. `ai_drafts.drafts_kept` is the
    drift signal, shown on `/admin`.
  - Merchant strings go inside a delimited untrusted block; `sanitiseMerchantText` stops
    anyone closing it early. The prompt's segment brief and audience count come from
    `DEFAULT_RFM_THRESHOLDS` and `customerIdsInSegment` — never retype either.
  - `ANTHROPIC_API_KEY` empty → 503 and the button is hidden; the api still boots.
    There is no premium gate any more (Campaigns are free, 2026-12): with a key set, any
    café can draft, so the 20/hour limiter, keyed on `merchantId` not IP because the
    resource is our bill, is now the only cap. Keep it.
  - The route resolves `programId` **before** the key check, deliberately, so the
    cross-tenant case stays provable in CI without a paid call. Don't reorder it.
- ✅ **Sign in with Google** (Day 29), on **both** surfaces: café owners (`/login`,
  `/signup`) and customers (`/m/[slug]`). Google Identity Services ID-token flow —
  **no client secret, no redirect URI, no callback route**, and `google-auth-library` was
  already a dependency. Passwords and the manual enrolment form both stay. Four things to
  know before touching `apps/api/src/auth/google.ts`:
  - 🚨 **The env var must never gain a `NEXT_PUBLIC_` twin.** Next inlines those into
    client bundles at **build** time while compose supplies env at **runtime**, so a
    client component reading one compiles to `""` in production — no button, no error,
    `.env` looking correct. The id is read in the **server** component and passed down as
    a prop, and any page doing so must export `force-dynamic` (a prerendered page reads
    the *build* env — `/signup` was static and needed it added). Both failure modes are
    grep-asserted in CI. Full write-up in `apps/web/src/lib/google.ts`.
  - ⚠️ **`email_verified` is load-bearing.** A Google sign-in whose verified email matches
    an existing password account **logs into that account** — safe only because Google
    asserts the address. Never relax that check. `google_sub` is matched first and written
    on link, because an email can change and `sub` cannot.
  - 🚨 **On enrolment, a present `googleIdToken` is the ONLY source of name and email**;
    whatever the body sent is discarded. Verifying a token proves who the caller is and
    says nothing about any other field they sent — reading the body's email alongside a
    valid token would let someone enrol as a person they are not.
  - Google gives a person, not a business, so owner signup is two calls with the same
    token: `needs_business_name`, then the name. Owners created this way have
    `password_hash NULL`, which `/login` already handles.
- ✅ **Remove and block customers** (Day 31, Stage 1): a café can delete a customer
  (fresh start, cards and history cascade) or block them (cards go `'blocked'` **and** a
  `customer_blocks` row stops them re-enrolling). An admin can block for one café or
  platform-wide. Four things to know:
  - **Most of the enforcement already existed.** `loyalty_cards.status = 'blocked'` has
    been in the enum since `001` and every write path already refused a non-active card.
    Nothing ever wrote it — the fourth piece of dead schema in three weeks.
  - **The block list holds HMACs, never addresses.** The row must outlive every café that
    knew the person, and a table of contact details for people whose café no longer
    exists is a profile we have no business holding. `display_hint` is masked.
  - ⚠️ **Rotating `BLOCKLIST_PEPPER` silently unblocks everyone** — no stored hash
    matches again and nothing errors. Empty pepper degrades to plain SHA-256.
  - 🚨 **The enrolment check hashes the email from the VERIFIED Google token**, never the
    body — the Day 29 trap, applied to blocks.
  - Normalisation deliberately stops at trim/lowercase (email) and digits-only (phone).
    Stripping Gmail dots or `+tags` would make a block broader than the café asked for,
    and a hash cannot be un-widened. `pnpm check:blocks` guards both directions.
- ✅ **Delete a café, and the derived cross-café customer view** (Day 31, Stage 2). This
  **overrules** the Day 23 note that said there deliberately was no `DELETE`. Four things
  to know:
  - 🚨 **Deleting a café silently revokes platform admin** from anyone whose staff
    account lives in it, because `platform_admins` cascades from `staff_users` cascades
    from `merchants`. Granting admin is SQL-only, so they would lock themselves out of
    `/admin` with nothing erroring. Hence two refusals rather than care: not your own
    café, and not any café holding a platform admin. **Both asserted — do not remove.**
  - The code is checked **last**, after both refusals, so a wrong code cannot probe which
    café ids exist. Seeded `1234`, bcrypt-hashed, changeable from `/admin`, rate-limited
    ten an hour per admin, and **fails closed** if the setting row is missing.
  - Hard delete, not `status = 'deleted'`, because `owner_email` is `UNIQUE` and the
    owner must be able to sign up again. The tombstone and audit row are written
    **before** the delete in the same transaction.
  - **There is no master customer table and there should not be one.** The cross-café
    view groups `customers` on normalised email/phone at query time (union-find, since
    two rows can match on either). A `GROUP BY` cannot drift the way `logo_url` and
    `points_current` did. ⚠️ Blocked state is read from `customer_blocks`, **never from
    card counts** — a removed-then-blocked customer has no cards and rendered as a normal
    member in exactly the view used to decide whether a block exists.

### Naming: three different names, on purpose

Local dir is `stampdeck` (legacy), the GitHub repo is `onusclub`, pnpm packages are `@onusclub/*`. The MySQL DB name, MySQL user, Docker volume, VPS deploy dir (`/docker/stampdeck/`) and the Google Wallet issuer project (`sippzy-wallet`) were **deliberately not renamed** in Day 13 — renaming them risks data loss for zero user-visible benefit. Customers never see these names.

## Where to look for the current plan

**[ROADMAP.md](./ROADMAP.md)** is the canonical source of truth for:
- Day-by-day history (every shipped feature)
- Deferred items (Wallet production approval, Resend domain, card customization, etc.) with the "why"
- Likely next-step candidates ranked by effort vs value
- How to onboard a fresh Claude session (or any new collaborator)

Read ROADMAP.md before planning anything new.

## Other key docs

- **[DEPLOY.md](./DEPLOY.md)** — first-time VPS deploy + day-to-day deploy commands.
- **[METABASE.md](./METABASE.md)** — wire the existing VPS Metabase to OnUsClub data, with 7 starter SQL queries.
- **[COMPETITORS.md](./COMPETITORS.md)** — the competitor map: ~35 companies in five tiers, what has been analysed, what to visit next, and what came out of each visit.
- **[PERKSTAR_ANALYSIS.md](./PERKSTAR_ANALYSIS.md)** — the one deep tear-down, from a paid sandbox account. The COPY list is fully shipped; items 9, 10, 11, 14, 15 remain.
- **[README.md](./README.md)** — local-dev quickstart.
