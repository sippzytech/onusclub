import type React from "react";
import {
  DEFAULT_CARD_DESIGN,
  renderCardStrip,
  sanitizeColor,
  type CardDesign,
} from "@onusclub/shared";

/**
 * The café's card as the customer will see it in their wallet: colour, logo
 * and name on top, the stamp strip (banner photo and own stamp image
 * included) in the middle, progress and reward below. The strip is drawn by
 * the same renderer as the Apple and Google passes, so what the customer
 * sees on the join page is what lands in their wallet.
 *
 * Server-safe (no hooks), for the customer pages (/m and /c).
 */
export function WalletCard({
  businessName,
  logoUrl,
  bannerUrl,
  stampImageUrl,
  design: designPatch,
  current,
  total,
  rewardText,
  className = "",
  demo = false,
}: {
  businessName: string;
  logoUrl?: string | null;
  bannerUrl?: string | null;
  stampImageUrl?: string | null;
  design?: Partial<CardDesign> | null;
  current: number;
  total: number;
  rewardText: string;
  className?: string;
  /**
   * Join page only: the card fills itself, one stamp at a time, then starts
   * over, so a new customer sees how it works before they sign up. Each step
   * is a separate render of the strip, stacked, with only one visible at a
   * time (pure CSS, so it works in a server component). Reduced motion shows
   * the empty card.
   */
  demo?: boolean;
}): JSX.Element {
  const design: CardDesign = { ...DEFAULT_CARD_DESIGN, ...(designPatch ?? {}) };
  const bg = sanitizeColor(design.backgroundColor, DEFAULT_CARD_DESIGN.backgroundColor);
  const fg = sanitizeColor(design.foregroundColor, "#FFFFFF");
  const drawable = total > 0 && total <= 30;
  const stripAt = (n: number): string =>
    renderCardStrip({
      current: n,
      total,
      design,
      width: 375,
      height: 144,
      backgroundImage: bannerUrl ?? null,
      stampImage: stampImageUrl ?? null,
    }).svg;
  const strip = drawable ? stripAt(current) : null;
  // Demo: frames 0..total, the full card held for two beats.
  const frames = demo && drawable ? [...Array.from({ length: total + 1 }, (_, i) => i), total] : null;
  const step = 0.9;
  const cycle = frames ? frames.length * step : 0;
  const pct = frames ? 100 / frames.length : 0;
  const frameStyle = (i: number): React.CSSProperties => ({
    gridArea: "1 / 1",
    opacity: i === 0 ? 1 : 0,
    animation: `wc-frame-${frames?.length} ${cycle}s ${i * step - cycle}s infinite`,
  });
  // Animate each node in a stack of frames, one visible at a time.
  const cycleOf = (nodes: (n: number) => React.ReactNode): React.ReactNode =>
    frames ? (
      <span className="grid">
        {frames.map((n, i) => (
          <span key={i} className="wc-frame" style={frameStyle(i)}>
            {nodes(n)}
          </span>
        ))}
      </span>
    ) : (
      nodes(current)
    );
  const initials =
    businessName
      .split(/\s+/)
      .map((w) => w[0])
      .slice(0, 2)
      .join("")
      .toUpperCase() || "OC";

  return (
    <div
      className={`overflow-hidden rounded-[22px] shadow-[0_30px_60px_-24px_rgba(13,28,19,0.55)] ring-1 ring-black/5 ${className}`}
      style={{ backgroundColor: bg, color: fg }}
    >
      {frames ? (
        <style
          dangerouslySetInnerHTML={{
            __html: `@keyframes wc-frame-${frames.length}{0%,${(pct - 0.5).toFixed(2)}%{opacity:1}${pct.toFixed(2)}%,100%{opacity:0}}@media (prefers-reduced-motion: reduce){.wc-frame{animation:none!important}}`,
          }}
        />
      ) : null}
      <div className="flex items-center gap-2.5 px-4 pb-3 pt-4">
        <span className="grid h-8 w-8 shrink-0 place-items-center overflow-hidden rounded-lg bg-white/90 text-[11px] font-bold text-[#14271C]">
          {logoUrl ? (
            // eslint-disable-next-line @next/next/no-img-element -- the api's public URL.
            <img src={logoUrl} alt="" className="h-full w-full object-contain" />
          ) : (
            initials
          )}
        </span>
        <span className="truncate text-[15px] font-bold">{businessName}</span>
        <span className="ml-auto shrink-0 text-right leading-tight">
          <span className="block text-[9px] font-semibold uppercase tracking-[0.12em] opacity-70">Stamps</span>
          <span className="block text-[15px] font-bold tabular-nums">
            {cycleOf((n) => `${n} / ${total}`)}
          </span>
        </span>
      </div>
      {frames ? (
        <div className="grid">
          {frames.map((n, i) => (
            <div
              key={i}
              className="wc-frame [&>svg]:block [&>svg]:h-auto [&>svg]:w-full"
              style={frameStyle(i)}
              dangerouslySetInnerHTML={{ __html: stripAt(n) }}
            />
          ))}
        </div>
      ) : strip ? (
        <div className="[&>svg]:block [&>svg]:h-auto [&>svg]:w-full" dangerouslySetInnerHTML={{ __html: strip }} />
      ) : null}
      <div className="flex items-end justify-between gap-3 px-4 pb-4 pt-3">
        <span className="min-w-0">
          <span className="block text-[9px] font-semibold uppercase tracking-[0.12em] opacity-70">Reward</span>
          <span className="block truncate text-[14px] font-semibold">{rewardText}</span>
        </span>
        <span className="shrink-0 text-[11px] opacity-80">
          {cycleOf((n) => (n >= total && total > 0 ? "🎉 Ready!" : `${Math.max(0, total - n)} to go`))}
        </span>
      </div>
    </div>
  );
}
