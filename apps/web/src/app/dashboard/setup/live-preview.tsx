"use client";

import { CARD_TEMPLATES, type CardDesign } from "@onusclub/shared";
import { CardPreview } from "../card-preview";

/**
 * The customer's wallet card, drawn by the same renderer the dashboard uses,
 * beside a setup form so the owner sees each answer land on the card as they
 * type. Sits on the dark brand panel used across the new screens.
 */
export function LivePreview({
  businessName,
  programName,
  rewardText,
  target,
  programType = "stamp",
  businessType,
  logoUrl,
  bannerUrl,
  stampImageUrl,
  design: designOverride,
}: {
  businessName: string;
  programName: string;
  rewardText: string;
  target: number;
  programType?: "stamp" | "points";
  /** A card-template id; when one matches, the preview takes its colours. */
  businessType?: string | null;
  logoUrl?: string | null;
  bannerUrl?: string | null;
  stampImageUrl?: string | null;
  /** The colour and icon picked in step 1; wins over the business type's template. */
  design?: Partial<CardDesign> | null;
}): JSX.Element {
  const template = businessType ? CARD_TEMPLATES.find((t) => t.id === businessType) : undefined;
  const design: Partial<CardDesign> | undefined = designOverride
    ? { ...template?.design, ...designOverride }
    : template?.design;
  // Part-filled, so the stamps read as stamps rather than an empty grid.
  const current = Math.max(1, Math.floor(target / 2));

  return (
    <div className="relative overflow-hidden rounded-[28px] bg-brand-green px-4 pb-8 pt-6 sm:px-6">
      <div
        aria-hidden
        className="pointer-events-none absolute -bottom-24 -right-16 h-64 w-64 rounded-full bg-[radial-gradient(circle,rgba(176,137,79,0.35),transparent_65%)]"
      />
      <p className="relative flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.14em] text-brand-cream/70">
        <span className="h-1.5 w-1.5 rounded-full bg-brand-gold" />
        Live preview
      </p>
      <div className="relative mt-5 flex justify-center">
        <CardPreview
          businessName={businessName.trim() || "Your business"}
          programName={programName.trim() || "Loyalty card"}
          rewardText={rewardText.trim() || "Your reward"}
          current={current}
          target={target}
          programType={programType}
          design={design}
          logoUrl={logoUrl}
          bannerUrl={bannerUrl}
          stampImageUrl={stampImageUrl}
        />
      </div>
      <p className="relative mt-4 text-center text-xs text-brand-cream/60">
        This is how it looks in your customer’s wallet.
      </p>
    </div>
  );
}
