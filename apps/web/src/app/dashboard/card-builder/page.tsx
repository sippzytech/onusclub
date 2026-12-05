import Link from "next/link";
import type { BusinessType, Card, MerchantBranding, Program } from "@onusclub/shared";
import { cardStyleDesign } from "@onusclub/shared";
import { apiFetch } from "@/lib/api";
import { requireSession } from "@/lib/session";
import { CreateProgramForm } from "../create-program-form";
import { DashboardShell } from "../dashboard-shell";
import { BusinessProfileForm } from "../setup/business-profile-form";

export const dynamic = "force-dynamic";

/**
 * The Card page: the same two screens an owner filled in during setup, so
 * there is one way to set up a card and it is the one they already know.
 *
 *   - The look: setup step 1 (name, type, colour, stamp, logo, banner), in
 *     "edit" mode, which saves in place.
 *   - The offer: setup step 2 (name, stamps, reward), pre-filled from the
 *     chosen offer and saved with PATCH /v1/programs/:id; or a new offer.
 *
 * It replaced a hex-code design editor, a template gallery, a second copy of
 * the join QR (now on the Overview) and a "Still to come" note.
 */

const TABS = [
  { id: "look", label: "The look" },
  { id: "offer", label: "The offer" },
] as const;

interface OfferConfig {
  stamps_required?: number;
  points_for_reward?: number;
  points_per_euro?: number;
}

export default async function CardBuilderPage({
  searchParams,
}: {
  searchParams: { tab?: string; offer?: string };
}): Promise<JSX.Element> {
  const { jwt, user, merchant, preferences, trial } = await requireSession();
  const [{ programs }, { cards }] = await Promise.all([
    apiFetch<{ programs: Program[] }>("/v1/programs", { jwt }),
    apiFetch<{ cards: Card[] }>("/v1/cards", { jwt }),
  ]);
  // Allowed to fail: the forms still work without images.
  const branding = await apiFetch<MerchantBranding>("/v1/me/branding", { jwt }).catch(() => null);

  const tab = searchParams.tab === "offer" || programs.length === 0 ? "offer" : "look";
  const savedStyle =
    branding?.stampIcon && branding.brandColor
      ? { cardColor: branding.brandColor, stampIcon: branding.stampIcon }
      : null;
  const styleDesign = savedStyle ? cardStyleDesign(savedStyle.cardColor, savedStyle.stampIcon) : null;

  const creating = searchParams.offer === "new" || programs.length === 0;
  const selected = creating ? null : programs.find((p) => p.id === searchParams.offer) ?? programs[0];
  const cfg = (selected?.configJson ?? {}) as OfferConfig;
  const holders = selected ? cards.filter((c) => c.programId === selected.id).length : 0;

  const tabHref = (t: string): string =>
    t === "look" ? "/dashboard/card-builder" : "/dashboard/card-builder?tab=offer";
  const offerHref = (id: string): string => `/dashboard/card-builder?tab=offer&offer=${id}`;

  return (
    <DashboardShell
      trial={trial}
      user={user}
      merchant={merchant}
      isPremium={preferences.isPremium}
      breadcrumb={merchant.businessName}
      title="Your card"
      actions={
        <nav aria-label="Card sections" className="inline-flex rounded-full bg-brand-green/[0.06] p-1 text-[13px] font-semibold">
          {TABS.map((t) => (
            <Link
              key={t.id}
              href={tabHref(t.id)}
              aria-current={tab === t.id ? "page" : undefined}
              className={`rounded-full px-4 py-2 transition-colors ${
                tab === t.id ? "bg-brand-green text-brand-cream" : "text-brand-green/60 hover:text-brand-green"
              }`}
            >
              {t.label}
            </Link>
          ))}
        </nav>
      }
    >
      {/* The same white card, headings and spacing as setup. */}
      <section className="rounded-[32px] bg-white p-6 shadow-[0_40px_90px_-40px_rgba(13,28,19,0.3)] ring-1 ring-brand-green/5 sm:p-10">
        {tab === "look" ? (
          <>
            <h2 className="text-[26px] font-extrabold leading-tight tracking-[-0.02em] text-brand-green sm:text-[30px]">
              How your card looks
            </h2>
            <p className="mt-2 max-w-xl text-[15px] leading-relaxed text-brand-olive">
              Your name, logo and colours go on every card you give out.
            </p>
            <div className="mt-8">
              <BusinessProfileForm
                mode="edit"
                initialBusinessName={merchant.businessName}
                initialBusinessType={(branding?.businessType as BusinessType | null) ?? null}
                ownerName={user.name}
                askOwnerName={false}
                initialLogoUrl={branding?.logoUrl ?? null}
                initialBannerUrl={branding?.bannerUrl ?? null}
                initialCardColor={savedStyle?.cardColor ?? null}
                initialStampIcon={savedStyle?.stampIcon ?? null}
                initialStampImageUrl={branding?.stampImageUrl ?? null}
              />
            </div>
          </>
        ) : (
          <>
            {programs.length > 0 ? (
              <div className="mb-8 flex flex-wrap gap-2">
                {programs.map((p) => {
                  const on = !creating && selected?.id === p.id;
                  return (
                    <Link
                      key={p.id}
                      href={offerHref(p.id)}
                      aria-current={on ? "page" : undefined}
                      className={`rounded-full px-4 py-2 text-[13px] font-semibold transition-colors ${
                        on
                          ? "bg-brand-green text-brand-cream"
                          : "bg-white text-brand-green ring-1 ring-brand-green/15 hover:ring-brand-gold"
                      }`}
                    >
                      {p.name}
                    </Link>
                  );
                })}
                <Link
                  href={offerHref("new")}
                  aria-current={creating ? "page" : undefined}
                  className={`rounded-full px-4 py-2 text-[13px] font-semibold transition-colors ${
                    creating
                      ? "bg-brand-green text-brand-cream"
                      : "text-brand-olive ring-1 ring-brand-green/25 hover:text-brand-green"
                  }`}
                >
                  + New offer
                </Link>
              </div>
            ) : null}

            <h2 className="text-[26px] font-extrabold leading-tight tracking-[-0.02em] text-brand-green sm:text-[30px]">
              {creating ? "What do your customers collect?" : "Your offer"}
            </h2>
            <p className="mt-2 max-w-xl text-[15px] leading-relaxed text-brand-olive">
              {creating
                ? "This is the deal you give people for coming back."
                : holders > 0
                  ? `${holders} customer${holders === 1 ? " has" : "s have"} this card. Changes reach their phones at their next stamp.`
                  : "The deal you give people for coming back."}
            </p>
            <div className="mt-8">
              <CreateProgramForm
                // A fresh form per offer, so switching offers resets the fields.
                key={selected?.id ?? "new"}
                previewBusinessName={merchant.businessName}
                previewLogoUrl={branding?.logoUrl ?? null}
                previewBannerUrl={branding?.bannerUrl ?? null}
                previewDesign={styleDesign}
                previewStampImageUrl={branding?.stampImageUrl ?? null}
                editing={
                  selected
                    ? {
                        id: selected.id,
                        programType: selected.programType === "points" ? "points" : "stamp",
                        name: selected.name,
                        rewardText: selected.rewardText,
                        stampsRequired: cfg.stamps_required ?? 6,
                        pointsForReward: cfg.points_for_reward ?? 100,
                        pointsPerEuro: cfg.points_per_euro ?? 1,
                        holders,
                      }
                    : undefined
                }
              />
            </div>
          </>
        )}
      </section>
    </DashboardShell>
  );
}
