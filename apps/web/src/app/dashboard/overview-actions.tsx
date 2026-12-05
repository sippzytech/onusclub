"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import QRCode from "qrcode";

/**
 * The two things done at the counter all day, at the top of the Overview:
 *
 *   - Scan a card: staff point the café's tablet or phone at the QR on the
 *     customer's wallet card. It used to be a tab ("Stamp & scan"); now it is
 *     the first thing on the first screen.
 *   - Join QR: the café's signup code, for a new customer to scan with their
 *     own phone. "Show full screen" turns the tablet into a sign to hold up.
 *
 * The QR carries the café's logo in the middle, so it is encoded with error
 * correction level H (up to 30% of it can be covered and still scan); the
 * logo covers about 5% of the area.
 */

export function OverviewActions({
  publicUrl,
  businessName,
  logoUrl,
  todayVisits,
}: {
  /** Null until the café is named (it then has no signup link yet). */
  publicUrl: string | null;
  businessName: string;
  logoUrl: string | null;
  /** Visits so far today, merchant-local, or null when unknown. */
  todayVisits: number | null;
}): JSX.Element {
  const [qrSvg, setQrSvg] = useState<string | null>(null);
  const [full, setFull] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!publicUrl) return;
    QRCode.toString(publicUrl, { type: "svg", margin: 0, errorCorrectionLevel: "H", color: { dark: "#14271C", light: "#FFFFFF" } })
      .then(setQrSvg)
      .catch(() => setQrSvg(null));
  }, [publicUrl]);

  useEffect(() => {
    if (!full) return;
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === "Escape") setFull(false);
    };
    window.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [full]);

  async function download(): Promise<void> {
    if (!publicUrl) return;
    const dataUrl = await QRCode.toDataURL(publicUrl, { margin: 2, width: 1024, errorCorrectionLevel: "H" });
    const a = document.createElement("a");
    a.href = dataUrl;
    a.download = "onusclub-join-qr.png";
    document.body.appendChild(a);
    a.click();
    a.remove();
  }

  async function copy(): Promise<void> {
    if (!publicUrl) return;
    await navigator.clipboard.writeText(publicUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  }

  const initials =
    businessName
      .split(/\s+/)
      .map((s) => s[0])
      .filter(Boolean)
      .slice(0, 2)
      .join("")
      .toUpperCase() || "OC";

  const qr = (size: string, badge: string): JSX.Element =>
    qrSvg ? (
      <div className={`relative ${size}`}>
        <div className="h-full w-full [&>svg]:h-full [&>svg]:w-full" dangerouslySetInnerHTML={{ __html: qrSvg }} />
        {/* The café's mark in the middle of its own code. */}
        <span className={`absolute left-1/2 top-1/2 grid -translate-x-1/2 -translate-y-1/2 place-items-center overflow-hidden rounded-full bg-white ring-4 ring-white ${badge}`}>
          {logoUrl ? (
            // eslint-disable-next-line @next/next/no-img-element -- the api's public URL.
            <img src={logoUrl} alt="" className="h-full w-full object-contain" />
          ) : (
            <span className="grid h-full w-full place-items-center rounded-full bg-brand-green font-bold text-brand-cream">{initials}</span>
          )}
        </span>
      </div>
    ) : (
      <div className={`${size} animate-pulse rounded-xl bg-brand-cream`} />
    );

  return (
    <>
      <div className="grid gap-3 lg:grid-cols-[1.4fr_1fr]">
        {/* Scan a card */}
        <Link
          href="/dashboard/scan?go=1"
          className="group relative flex min-h-[188px] items-center gap-4 overflow-hidden sm:gap-6 rounded-[22px] bg-brand-green p-5 text-brand-cream shadow-[0_30px_60px_-34px_rgba(13,28,19,0.7)] transition-transform duration-300 hover:-translate-y-0.5 sm:p-6"
        >
          {/* Warm glow, as on the website's dark panels. */}
          <span aria-hidden className="pointer-events-none absolute -right-20 -top-24 h-72 w-72 rounded-full bg-[radial-gradient(circle,rgba(176,137,79,0.38),transparent_65%)]" />
          <span aria-hidden className="pointer-events-none absolute -bottom-28 left-1/3 h-64 w-64 rounded-full bg-[radial-gradient(circle,rgba(214,230,207,0.12),transparent_65%)]" />

          {/* Viewfinder with a sweeping scan line over a little wallet QR. */}
          <span aria-hidden className="relative grid h-[84px] w-[84px] shrink-0 place-items-center sm:h-[128px] sm:w-[128px]">
            <span className="absolute inset-0 rounded-[18px] border-2 border-transparent [border-image:none]">
              <span className="absolute left-0 top-0 h-6 w-6 rounded-tl-[14px] border-l-[3px] border-t-[3px] border-brand-gold" />
              <span className="absolute right-0 top-0 h-6 w-6 rounded-tr-[14px] border-r-[3px] border-t-[3px] border-brand-gold" />
              <span className="absolute bottom-0 left-0 h-6 w-6 rounded-bl-[14px] border-b-[3px] border-l-[3px] border-brand-gold" />
              <span className="absolute bottom-0 right-0 h-6 w-6 rounded-br-[14px] border-b-[3px] border-r-[3px] border-brand-gold" />
            </span>
            <span className="grid h-[64%] w-[64%] grid-cols-5 grid-rows-5 gap-[3px] rounded-lg bg-brand-cream p-2 opacity-90">
              {[1, 1, 0, 1, 1, 1, 0, 1, 0, 1, 0, 1, 1, 0, 0, 1, 0, 0, 1, 1, 1, 1, 0, 1, 1].map((on, i) => (
                <span key={i} className={on ? "rounded-[2px] bg-brand-green" : ""} />
              ))}
            </span>
            <span className="ov-scanline absolute inset-x-2 top-2 h-[3px] rounded-full bg-brand-gold shadow-[0_0_16px_4px_rgba(176,137,79,0.7)]" />
          </span>

          <span className="relative min-w-0">
            <span className="block text-[12px] font-semibold uppercase tracking-[0.14em] text-brand-gold">At the counter</span>
            <span className="mt-1 block text-[28px] font-extrabold leading-[1.05] tracking-[-0.02em] sm:text-[34px]">
              Scan a card
            </span>
            <span className="mt-1.5 block text-[14px] text-brand-cream/70">
              Point the camera at the QR on their wallet card. Stamp a visit or hand out a reward.
            </span>
            <span className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-2">
              <span className="inline-flex h-11 items-center gap-2 whitespace-nowrap rounded-full bg-brand-gold px-5 text-[14px] font-semibold text-brand-green transition-colors group-hover:bg-[#c09a5f]">
                <svg viewBox="0 0 20 20" fill="none" className="h-4 w-4" aria-hidden>
                  <path d="M3 7V4h3M14 4h3v3M17 13v3h-3M6 17H3v-3" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
                </svg>
                Open camera
              </span>
              {todayVisits !== null ? (
                <span className="whitespace-nowrap text-[13px] text-brand-cream/60">
                  <span className="font-bold text-brand-cream">{todayVisits}</span> visit{todayVisits === 1 ? "" : "s"} today
                </span>
              ) : null}
            </span>
          </span>
        </Link>

        {/* Join QR */}
        <div className="flex min-h-[188px] items-center gap-5 rounded-[22px] bg-white p-5 ring-1 ring-brand-green/10 sm:p-6">
          <button
            type="button"
            onClick={() => setFull(true)}
            disabled={!publicUrl}
            className="shrink-0 rounded-2xl bg-white p-2.5 shadow-[0_18px_40px_-24px_rgba(13,28,19,0.5)] ring-1 ring-brand-green/10 transition-transform hover:scale-[1.03]"
            aria-label="Show the join QR full screen"
          >
            {qr("h-[112px] w-[112px] sm:h-[124px] sm:w-[124px]", "h-8 w-8 text-[10px]")}
          </button>
          <div className="min-w-0">
            <p className="text-[12px] font-semibold uppercase tracking-[0.14em] text-brand-gold">New customer?</p>
            <p className="mt-1 text-[19px] font-extrabold leading-tight tracking-[-0.01em] text-brand-green">
              Show this to join
            </p>
            <p className="mt-1 text-[13px] text-brand-olive">They scan it with their camera and the card lands in their wallet.</p>
            <div className="mt-3 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setFull(true)}
                disabled={!publicUrl}
                className="inline-flex h-9 items-center rounded-full bg-brand-green px-4 text-[13px] font-semibold text-brand-cream hover:bg-brand-green-deep disabled:opacity-50"
              >
                Show full screen
              </button>
              <button
                type="button"
                onClick={() => void download()}
                disabled={!publicUrl}
                className="inline-flex h-9 items-center rounded-full px-3 text-[13px] font-semibold text-brand-olive ring-1 ring-brand-green/15 hover:text-brand-green disabled:opacity-50"
              >
                Download
              </button>
              <button
                type="button"
                onClick={() => void copy()}
                disabled={!publicUrl}
                className="inline-flex h-9 items-center rounded-full px-3 text-[13px] font-semibold text-brand-olive ring-1 ring-brand-green/15 hover:text-brand-green disabled:opacity-50"
              >
                {copied ? "Copied" : "Copy link"}
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Full screen: the tablet becomes a sign to turn toward the customer. */}
      {full && publicUrl ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Join QR code"
          onClick={() => setFull(false)}
          className="fixed inset-0 z-[60] flex cursor-pointer flex-col items-center justify-center overflow-hidden bg-brand-green px-6 text-center text-brand-cream"
        >
          <span aria-hidden className="pointer-events-none absolute -left-32 -top-32 h-[28rem] w-[28rem] rounded-full bg-[radial-gradient(circle,rgba(176,137,79,0.35),transparent_65%)]" />
          <span aria-hidden className="pointer-events-none absolute -bottom-40 -right-24 h-[30rem] w-[30rem] rounded-full bg-[radial-gradient(circle,rgba(214,230,207,0.14),transparent_65%)]" />

          <p className="relative text-[13px] font-semibold uppercase tracking-[0.2em] text-brand-gold">{businessName}</p>
          <h2 className="relative mt-2 text-[clamp(30px,6vw,56px)] font-extrabold leading-[1.02] tracking-[-0.03em]">
            Get your loyalty card
          </h2>

          <div className="relative mt-12">
            <span aria-hidden className="ov-ripple absolute inset-0 rounded-[36px] ring-2 ring-brand-gold/60" />
            <span aria-hidden className="ov-ripple absolute inset-0 rounded-[36px] ring-2 ring-brand-gold/60 [animation-delay:1.2s]" />
            <div className="relative rounded-[36px] bg-white p-6 shadow-2xl">
              {qr("h-[min(62vw,46vh)] w-[min(62vw,46vh)]", "h-[18%] w-[18%] text-[clamp(14px,2.4vw,22px)]")}
            </div>
          </div>

          <p className="relative mt-8 max-w-md text-[clamp(16px,2.2vw,20px)] text-brand-cream/80">
            Open your phone camera and point it here. Your card goes straight into your wallet. No app needed.
          </p>
          <p className="relative mt-6 text-[12px] text-brand-cream/45">Tap anywhere to close</p>
        </div>
      ) : null}
    </>
  );
}
