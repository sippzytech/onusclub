import {
  DEFAULT_CARD_DESIGN,
  renderCardStrip,
  sanitizeColor,
  type CardDesign,
  type StampIconId,
} from "@onusclub/shared";

/**
 * "How it looks on the customer's phone."
 *
 * Mirrors the wallet-pass anatomy documented in docs/card-design/README.md:
 * title bar (logo + name) → strip (stamps over the banner photo or a tiled
 * motif) → field row → body fill → barcode. The strip is drawn by the same
 * renderer and at the same 375×144 shape as the real Apple strip, so the
 * preview cannot drift from the pass. Stamp programs get the badge grid; points programs get a progress
 * bar, because a grid of 420/1000 would be nonsense.
 *
 * Server component — the grid is a plain SVG string, no client JS involved.
 */

export interface CardPreviewProps {
  businessName: string;
  programName: string;
  rewardText: string;
  current: number;
  target: number;
  programType: "stamp" | "points";
  brandColor?: string | null;
  /** Pre-rendered QR SVG. Falls back to a placeholder block when omitted. */
  qrSvg?: string | null;
  /** Overrides on top of DEFAULT_CARD_DESIGN — the editor will drive these. */
  design?: Partial<CardDesign>;
  /** Shrink for use in a list of programs. */
  size?: "full" | "compact";
  /** The café's logo, top-left beside the name, where both wallets put it. */
  logoUrl?: string | null;
  /** The café's banner photo, behind the stamps (URL or data: URI). */
  bannerUrl?: string | null;
  /** The café's own stamp image; drawn when the design's stampImage is on. */
  stampImageUrl?: string | null;
}

export function CardPreview({
  businessName,
  programName,
  rewardText,
  current,
  target,
  programType,
  brandColor,
  qrSvg,
  design,
  size = "full",
  logoUrl,
  bannerUrl,
  stampImageUrl,
}: CardPreviewProps): JSX.Element {
  const d: CardDesign = {
    ...DEFAULT_CARD_DESIGN,
    ...(brandColor ? { backgroundColor: brandColor } : {}),
    ...design,
  };
  const bg = sanitizeColor(d.backgroundColor, DEFAULT_CARD_DESIGN.backgroundColor);
  const fg = sanitizeColor(d.foregroundColor, "#FFFFFF");

  const isStamp = programType === "stamp";
  const remaining = Math.max(0, target - current);

  const grid =
    isStamp && target > 0 && target <= 30
      ? renderCardStrip({
          current,
          total: target,
          design: d,
          width: 375,
          height: 144,
          backgroundImage: bannerUrl ?? null,
          stampImage: stampImageUrl ?? null,
        })
      : null;

  const pct = target > 0 ? Math.min(100, Math.round((current / target) * 100)) : 0;
  const compact = size === "compact";
  // max-w-full: on a narrow phone the mockup shrinks rather than widening
  // the form it sits beside.
  const frameWidth = compact ? "w-[210px] max-w-full" : "w-[280px] max-w-full";

  // A modern iPhone at its real proportions (about 1 : 2.05), showing
  // Wallet's opened-pass view: black backdrop, close and more buttons, the
  // pass, and the home indicator. The screen keeps the phone's shape rather
  // than collapsing to the pass: a pass is short, and the empty space below
  // it is exactly what Wallet shows on a real device. The compact size (the
  // template gallery) drops the fixed height so a grid of them stays tidy.
  const screenShape = compact ? "" : "aspect-[1/2.05]";

  return (
    <div className={`${frameWidth} shrink-0`}>
      {/* Phone frame: thin metallic edge, side buttons, deep soft shadow */}
      <div
        className={`relative bg-[#070c0a] ${compact ? "rounded-[34px] p-[7px]" : "rounded-[46px] p-[9px]"}`}
        style={{
          boxShadow:
            "0 0 0 1.5px #2c3a35, 0 0 0 6px rgba(255,255,255,0.08), 0 30px 60px -24px rgba(10,27,23,0.55), 0 10px 24px -10px rgba(10,27,23,0.35)",
        }}
      >
        <span aria-hidden className="absolute -left-[3px] top-[18%] h-[7%] w-[3px] rounded-l bg-[#1d2622]" />
        <span aria-hidden className="absolute -left-[3px] top-[28%] h-[11%] w-[3px] rounded-l bg-[#1d2622]" />
        <span aria-hidden className="absolute -right-[3px] top-[24%] h-[14%] w-[3px] rounded-r bg-[#1d2622]" />
        <div
          className={`relative overflow-hidden bg-black ${compact ? "rounded-[28px]" : "rounded-[38px]"} ${screenShape}`}
        >
          {/* Dynamic Island */}
          <div
            aria-hidden
            className={`absolute left-1/2 z-10 -translate-x-1/2 rounded-full bg-[#050505] ${
              compact ? "top-[7px] h-[18px] w-[62px]" : "top-[9px] h-[24px] w-[82px]"
            }`}
          />
          {/* Status bar */}
          <div
            aria-hidden
            className={`flex items-center justify-between font-semibold text-white ${
              compact ? "h-[30px] px-5 text-[9px]" : "h-[40px] px-7 text-[12px]"
            }`}
          >
            <span>9:41</span>
            <span className="flex items-center gap-1">
              <svg viewBox="0 0 14 9" fill="currentColor" className="h-[8px] w-auto">
                <rect x="0" y="6" width="2.5" height="3" rx="0.6" />
                <rect x="3.8" y="4" width="2.5" height="5" rx="0.6" />
                <rect x="7.6" y="2" width="2.5" height="7" rx="0.6" />
                <rect x="11.4" y="0" width="2.5" height="9" rx="0.6" />
              </svg>
              <svg viewBox="0 0 25 12" fill="none" className="h-[9px] w-auto">
                <rect x="0.5" y="0.5" width="21" height="11" rx="3" stroke="currentColor" opacity="0.4" />
                <rect x="2" y="2" width="16" height="8" rx="1.8" fill="currentColor" />
              </svg>
            </span>
          </div>
          {/* Wallet's close and more buttons */}
          <div aria-hidden className={`flex items-center justify-between ${compact ? "px-3 pb-2" : "px-3.5 pb-3"}`}>
            {["✕", "•••"].map((g) => (
              <span
                key={g}
                className={`grid place-items-center rounded-full bg-white/15 font-semibold text-white ${
                  compact ? "h-6 w-6 text-[9px]" : "h-8 w-8 text-[11px]"
                }`}
              >
                {g}
              </span>
            ))}
          </div>
          {/* Home indicator */}
          <div
            aria-hidden
            className={`absolute bottom-[7px] left-1/2 h-[4px] -translate-x-1/2 rounded-full bg-white/70 ${
              compact ? "w-[70px]" : "w-[96px]"
            }`}
          />

          <div className="px-2.5 pb-6">
            {/* The pass itself */}
            <div
              className="overflow-hidden rounded-xl shadow-sm"
              style={{ backgroundColor: bg, color: fg }}
            >
              <div className="flex items-center gap-1.5 px-3 pb-2 pt-2.5">
                {logoUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element -- a
                  // data: URI while uploading, or the api's public logo URL.
                  <img src={logoUrl} alt="" className="h-[18px] w-[18px] shrink-0 rounded-[4px] object-contain" />
                ) : null}
                <p className="truncate text-[10px] font-medium opacity-90">
                  {businessName}
                </p>
              </div>

              {grid ? (
                <div
                  className="[&>svg]:block [&>svg]:h-auto [&>svg]:w-full"
                  dangerouslySetInnerHTML={{ __html: grid.svg }}
                />
              ) : (
                <div className="px-3 py-4">
                  <div className="h-2 w-full overflow-hidden rounded-full bg-white/25">
                    <div
                      className="h-full rounded-full"
                      style={{
                        width: `${pct}%`,
                        backgroundColor: sanitizeColor(d.stampFilledColor, "#C8A24A"),
                      }}
                    />
                  </div>
                  <p className="mt-2 text-center font-medium tabular-nums">
                    {current}
                    <span className="opacity-70">/{target}</span>{" "}
                    <span className="text-[10px] uppercase tracking-wide opacity-70">
                      points
                    </span>
                  </p>
                </div>
              )}

              {/* Field row — the two labels every wallet pass carries */}
              <div className="flex items-start justify-between gap-2 px-3 pb-3 pt-2">
                <div className="min-w-0">
                  <p className="text-[7px] uppercase tracking-wider opacity-70">
                    {d.progressLabel}
                  </p>
                  <p className="truncate text-[11px] font-medium">
                    {remaining > 0
                      ? `${remaining} ${isStamp ? "stamps" : "points"}`
                      : "Ready!"}
                  </p>
                </div>
                <div className="min-w-0 text-right">
                  <p className="text-[7px] uppercase tracking-wider opacity-70">
                    {d.rewardsLabel}
                  </p>
                  <p className="truncate text-[11px] font-medium">{rewardText}</p>
                </div>
              </div>

              {/* Barcode block */}
              <div className="px-3 pb-3">
                <div className="mx-auto flex h-[70px] w-[70px] items-center justify-center rounded-md bg-white p-1">
                  {qrSvg ? (
                    <div
                      className="[&>svg]:block [&>svg]:h-full [&>svg]:w-full"
                      dangerouslySetInnerHTML={{ __html: qrSvg }}
                    />
                  ) : (
                    <div
                      className="[&>svg]:block [&>svg]:h-full [&>svg]:w-full"
                      dangerouslySetInnerHTML={{ __html: SAMPLE_QR_SVG }}
                    />
                  )}
                </div>
              </div>
            </div>

            <p className="mt-2 text-center text-[9px] text-white/40">
              {programName}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}

/**
 * A QR-shaped stand-in for previews, where there is no card yet to encode:
 * the three finder squares, timing rows and a fixed pseudo-random module
 * field, 25×25 like a real version-2 code. Decorative and deliberately not
 * scannable. The previous stand-in was vertical stripes, which read as a
 * barcode rather than the QR every pass actually carries.
 */
const SAMPLE_QR_SVG = (() => {
  const n = 25;
  const cells: string[] = [];
  const inFinder = (x: number, y: number): boolean =>
    (x < 8 && y < 8) || (x >= n - 8 && y < 8) || (x < 8 && y >= n - 8);
  let seed = 11;
  const rnd = (): number => {
    seed = (seed * 9301 + 49297) % 233280;
    return seed / 233280;
  };
  for (let y = 0; y < n; y += 1) {
    for (let x = 0; x < n; x += 1) {
      if (inFinder(x, y)) continue;
      const timing = (x === 6 || y === 6) && (x + y) % 2 === 0;
      if (timing || rnd() > 0.5) cells.push(`<rect x="${x}" y="${y}" width="1" height="1"/>`);
    }
  }
  const finder = (x: number, y: number): string =>
    `<rect x="${x}" y="${y}" width="7" height="7"/>` +
    `<rect x="${x + 1}" y="${y + 1}" width="5" height="5" fill="#fff"/>` +
    `<rect x="${x + 2}" y="${y + 2}" width="3" height="3"/>`;
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${n} ${n}" shape-rendering="crispEdges" fill="#111">` +
    cells.join("") +
    finder(0, 0) +
    finder(n - 7, 0) +
    finder(0, n - 7) +
    `</svg>`
  );
})();
