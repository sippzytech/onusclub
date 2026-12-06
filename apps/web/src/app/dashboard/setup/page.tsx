import Link from "next/link";
import { cardStyleDesign, type BusinessType, type Customer, type MerchantBranding, type Program } from "@onusclub/shared";
import { apiFetch } from "@/lib/api";
import { requireSession } from "@/lib/session";
import { CreateProgramForm } from "../create-program-form";
import { QrShareCard } from "../qr-share-card";
import { SetupShell } from "./setup-shell";
import { BusinessProfileForm } from "./business-profile-form";

export const dynamic = "force-dynamic";

/**
 * Guided first-run setup — one decision per screen.
 *
 * WHY THIS EXISTS
 *
 * A real café owner was handed the finished dashboard the moment he signed
 * up: nine navigation items, four empty stat cards, a QR code for a signup
 * page with nothing to sign up to, and no indication of which of those he was
 * supposed to deal with first. His words were "the main and big confusing
 * part is onboarding a café". The product was not missing features; it was
 * showing all of them at once to someone who had not yet made a single
 * decision.
 *
 * 🚨 EVERY STEP IS DERIVED FROM REAL STATE. No "setup_completed" column, no
 * cookie, no progress counter. Same rule as the Overview checklist, for the
 * same reasons: nothing to migrate, nothing that can desync, and a café that
 * deletes its only offer correctly finds itself back at step one.
 *
 * It also means pressing Save anywhere in here advances the wizard by itself,
 * because the thing the step was waiting for has actually happened. That is
 * the fix for the second complaint: he customised his card, pressed Save,
 * and the screen simply stayed put with no hint of what came next.
 *
 * ⚠️ This page does NOT trap anyone. Every screen carries a way out to the
 * full dashboard, and the Overview checklist is still there for whoever takes
 * it. A wizard you cannot leave is a worse kind of confusion than the one it
 * replaced.
 */

export default async function SetupPage({
  searchParams,
}: {
  searchParams: { step?: string };
}): Promise<JSX.Element> {
  const { jwt, user, merchant, publicSlug, preferences, trial } = await requireSession();

  const [{ programs }, { customers }] = await Promise.all([
    apiFetch<{ programs: Program[] }>("/v1/programs", { jwt }),
    apiFetch<{ customers: Customer[] }>("/v1/customers", { jwt }),
  ]);

  // Allowed to fail, exactly as on Overview — a missing branding endpoint
  // must not take down the page an owner needs in order to get started.
  const branding = await apiFetch<MerchantBranding>("/v1/me/branding", { jwt }).catch(
    () => null
  );


  // The card's look is chosen in step 1 now (colour + stamp icon), so there
  // is no separate design step. The Card builder still has the full editor.
  // stampIcon null means step 1's style was never saved, and brandColor is
  // then the old '#000000' column default rather than a choice.
  const savedStyle =
    branding?.stampIcon && branding.brandColor
      ? { cardColor: branding.brandColor, stampIcon: branding.stampIcon }
      : null;
  const styleDesign = savedStyle ? cardStyleDesign(savedStyle.cardColor, savedStyle.stampIcon) : null;

  // Named is the first step: signup asks only for email and password, so a
  // brand-new café arrives here with business_name ''. Every other step needs
  // the name (the offer and card show it), so it cannot be skipped.
  const named = merchant.businessName !== "";

  const done = [
    named,
    programs.length > 0,
    customers.length > 0,
  ];
  const total = done.length;
  const completed = done.filter(Boolean).length;

  // The step to land on: the first unfinished one. `?step=` overrides it so
  // someone can go back and change an earlier answer, but it can never point
  // past the end.
  const firstUnfinished = done.findIndex((d) => !d);
  const natural = firstUnfinished === -1 ? total - 1 : firstUnfinished;
  const requested = Number(searchParams.step);
  const step = !named
    ? 0
    : Number.isInteger(requested) && requested >= 0 && requested < total
      ? requested
      : natural;

  const allDone = completed === total;

  return (
    <SetupShell
      businessName={merchant.businessName}
      step={step}
      completed={completed}
      total={total}
      done={done}
      allDone={allDone}
    >
      {step === 0 ? (
        <section>
          <h2 className="text-[26px] font-extrabold leading-tight tracking-[-0.02em] text-brand-green sm:text-[30px]">
            Tell us about your business
          </h2>
          <p className="mt-2 max-w-xl text-[15px] leading-relaxed text-brand-olive">
            Your name, logo and colours go on every card you give out. You can
            change them later.
          </p>
          <div className="mt-8">
            <BusinessProfileForm
              initialBusinessName={merchant.businessName}
              initialBusinessType={(branding?.businessType as BusinessType | null) ?? null}
              ownerName={user.name}
              askOwnerName={!user.name}
              initialLogoUrl={branding?.logoUrl ?? null}
              initialBannerUrl={branding?.bannerUrl ?? null}
              initialCardColor={savedStyle?.cardColor ?? null}
              initialStampIcon={savedStyle?.stampIcon ?? null}
              initialStampImageUrl={branding?.stampImageUrl ?? null}
            />
          </div>
        </section>
      ) : null}

      {step === 1 ? (
        <section>
          <h2 className="text-[26px] font-extrabold leading-tight tracking-[-0.02em] text-brand-green sm:text-[30px]">
            What do your customers collect?
          </h2>
          <p className="mt-2 max-w-xl text-[15px] leading-relaxed text-brand-olive">
            This is the deal you give people for coming back. Most cafés go
            with something like{" "}
            <span className="text-brand-green">
              &ldquo;collect 6 stamps, get a free coffee&rdquo;
            </span>
            . You can change it any time.
          </p>
          <div className="mt-8">
            <CreateProgramForm
              previewBusinessName={merchant.businessName}
              previewLogoUrl={branding?.logoUrl ?? null}
              previewBannerUrl={branding?.bannerUrl ?? null}
              previewDesign={styleDesign}
              previewStampImageUrl={branding?.stampImageUrl ?? null}
            />
          </div>
          {programs.length > 0 ? (
            <p className="mt-5 inline-flex items-center gap-2 rounded-full bg-brand-gold/15 px-4 py-2 text-sm font-semibold text-brand-green">
              ✓ {programs.length} offer{programs.length === 1 ? "" : "s"} created.
            </p>
          ) : null}
        </section>
      ) : null}

      {step === 2 ? (
        <section>
          <h2 className="text-[26px] font-extrabold leading-tight tracking-[-0.02em] text-brand-green sm:text-[30px]">
            Get your first customer on the card
          </h2>
          <p className="mt-2 max-w-xl text-[15px] leading-relaxed text-brand-olive">
            Print this and put it by the till. Customers scan it with their
            camera, fill in a short form, and the card goes straight into their
            wallet. They don’t need an app.
          </p>

          {publicSlug ? (
            <div className="mt-8">
              <QrShareCard publicUrl={publicUrlFor(publicSlug)} />
            </div>
          ) : null}

          <p className="mt-6 text-sm text-brand-olive">
            Or{" "}
            <Link
              href="/dashboard/customers"
              className="underline text-brand-green"
            >
              add someone by hand
            </Link>{" "}
            if you want to try it on your own phone first.
          </p>

          {customers.length > 0 ? (
            <p className="mt-5 inline-flex items-center gap-2 rounded-full bg-brand-gold/15 px-4 py-2 text-sm font-semibold text-brand-green">
              ✓ {customers.length} customer{customers.length === 1 ? "" : "s"} so far.
            </p>
          ) : null}
        </section>
      ) : null}
    </SetupShell>
  );
}

function publicUrlFor(slug: string): string {
  const base = process.env.NEXT_PUBLIC_WEB_BASE ?? "http://localhost:3001";
  return `${base.replace(/\/$/, "")}/m/${slug}`;
}
