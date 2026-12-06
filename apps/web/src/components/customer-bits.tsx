import type React from "react";
import { frauncesItalic } from "@/components/brand/fonts";

/**
 * Decorative pieces shared by the two customer pages (/m join, /c card).
 * Server-safe, pure markup and CSS (ov-* animations in globals.css, all off
 * under prefers-reduced-motion).
 */

/** The café's colour across the top: glows, a rubber-stamp seal, a wavy edge. */
export function HeroBackdrop({ businessName }: { businessName: string }): JSX.Element {
  const ring = `${businessName} · Loyalty club · `.toUpperCase();
  return (
    <>
      <span aria-hidden className="pointer-events-none absolute -right-24 -top-24 h-72 w-72 rounded-full bg-[radial-gradient(circle,rgba(176,137,79,0.5),transparent_65%)]" />
      <span aria-hidden className="pointer-events-none absolute -bottom-32 -left-20 h-72 w-72 rounded-full bg-[radial-gradient(circle,rgba(255,255,255,0.14),transparent_65%)]" />
      {/* A rubber-stamp seal, like the ones on a paper card */}
      <svg
        aria-hidden
        viewBox="0 0 200 200"
        className="pointer-events-none absolute -left-10 top-6 h-40 w-40 -rotate-12 text-white/[0.13] sm:left-6"
      >
        <defs>
          <path id="seal-ring" d="M100,100 m-74,0 a74,74 0 1,1 148,0 a74,74 0 1,1 -148,0" />
        </defs>
        <circle cx="100" cy="100" r="94" fill="none" stroke="currentColor" strokeWidth="3" />
        <circle cx="100" cy="100" r="58" fill="none" stroke="currentColor" strokeWidth="2" strokeDasharray="4 5" />
        <text fill="currentColor" fontSize="15" fontWeight="800" letterSpacing="3">
          <textPath href="#seal-ring" textLength="462">{ring}</textPath>
        </text>
        <path
          d="M78 92h38v14a19 19 0 0 1-38 0zM116 96h6a7 7 0 0 1 0 14h-7"
          fill="none"
          stroke="currentColor"
          strokeWidth="5"
          strokeLinejoin="round"
        />
      </svg>
      {/* Wavy bottom edge into the page */}
      <svg
        aria-hidden
        viewBox="0 0 400 40"
        preserveAspectRatio="none"
        className="pointer-events-none absolute inset-x-0 -bottom-px h-10 w-full text-[#fbfaf7]"
      >
        <path d="M0 22 C60 4 120 40 200 22 S340 4 400 22 V40 H0 Z" fill="currentColor" />
      </svg>
    </>
  );
}

/** Words that roll in one after another. */
export function RollIn({ text, start = 0 }: { text: string; start?: number }): JSX.Element {
  return (
    <>
      {text.split(" ").map((w, i, all) => (
        <span key={i} className="ov-word" style={{ animationDelay: `${start + i * 0.08}s` }}>
          {w}
          {i < all.length - 1 ? " " : ""}
        </span>
      ))}
    </>
  );
}

/** A card with a tilt and a light sweeping across it. */
export function ShinyTilt({ children, tilt = -2 }: { children: React.ReactNode; tilt?: number }): JSX.Element {
  return (
    <div style={{ transform: `rotate(${tilt}deg)` }}>
      <div className="ov-float relative">
        {children}
        <span aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden rounded-[22px]">
          <span className="ov-shine absolute inset-y-0 left-0 w-1/3 bg-gradient-to-r from-transparent via-white/25 to-transparent" />
        </span>
      </div>
    </div>
  );
}

/** Three little steps: join, visit, treat. */
export function HowItWorks({ total, reward }: { total: number; reward: string }): JSX.Element {
  const steps = [
    {
      title: "Join",
      text: "20 seconds, right here",
      icon: (
        <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <rect x="6" y="2.5" width="12" height="19" rx="3" />
          <path d="M10.5 18.5h3" />
          <path d="M9.5 10.5l2 2 3.5-4" />
        </svg>
      ),
    },
    {
      title: "Visit",
      text: "Get a stamp each time",
      icon: (
        <span className="relative">
          <span className="absolute -top-2 left-[7px] flex gap-[3px]">
            <span className="ov-steam block h-2 w-[2px] rounded bg-current" />
            <span className="ov-steam block h-2 w-[2px] rounded bg-current" style={{ animationDelay: "0.7s" }} />
            <span className="ov-steam block h-2 w-[2px] rounded bg-current" style={{ animationDelay: "1.4s" }} />
          </span>
          <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
            <path d="M4 9h12v5a6 6 0 0 1-12 0z" />
            <path d="M16 10.5h1.5a2.5 2.5 0 0 1 0 5H16" />
          </svg>
        </span>
      ),
    },
    {
      title: "Treat",
      text: `${total} stamps, ${reward}`,
      icon: (
        <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <rect x="3.5" y="9" width="17" height="11.5" rx="2" />
          <path d="M2.5 9h19M12 9v11.5" />
          <path d="M12 9c-1.5-3.5-5.5-4-5.5-1.5S10 9 12 9zM12 9c1.5-3.5 5.5-4 5.5-1.5S14 9 12 9z" />
        </svg>
      ),
    },
  ];
  return (
    <div className="relative grid grid-cols-3 gap-2">
      <span aria-hidden className="absolute left-[16%] right-[16%] top-7 border-t-2 border-dashed border-[#b0894f]/40" />
      {steps.map((s, i) => (
        <div key={s.title} className="ov-rise relative text-center" style={{ animationDelay: `${0.3 + i * 0.15}s` }}>
          <span className="relative mx-auto grid h-14 w-14 place-items-center rounded-full bg-white text-[#14271C] shadow-[0_10px_24px_-12px_rgba(13,28,19,0.45)] ring-1 ring-black/5">
            {s.icon}
            <span className="absolute -right-1 -top-1 grid h-5 w-5 place-items-center rounded-full bg-[#b0894f] text-[10px] font-bold text-white">
              {i + 1}
            </span>
          </span>
          <p className={`${frauncesItalic.className} mt-2 text-[19px] leading-none text-[#14271C]`}>{s.title}</p>
          <p className="mt-1 text-[11.5px] leading-snug text-[#5f6b58]">{s.text}</p>
        </div>
      ))}
    </div>
  );
}

/**
 * A white card cut like a ticket: a stub on top, a dashed tear line with a
 * half circle bitten out of each side, then the body.
 */
export function Ticket({ stub, children }: { stub: React.ReactNode; children: React.ReactNode }): JSX.Element {
  return (
    <div className="rounded-[28px] bg-white shadow-[0_30px_70px_-40px_rgba(13,28,19,0.35)] ring-1 ring-black/5">
      <div className="px-6 pb-5 pt-6">{stub}</div>
      <div aria-hidden className="relative h-0">
        <span className="absolute -left-3 -top-3 h-6 w-6 rounded-full bg-[#fbfaf7] shadow-[inset_-1px_0_0_rgba(0,0,0,0.05)]" />
        <span className="absolute -right-3 -top-3 h-6 w-6 rounded-full bg-[#fbfaf7] shadow-[inset_1px_0_0_rgba(0,0,0,0.05)]" />
        <span className="absolute inset-x-5 top-0 border-t-2 border-dashed border-black/10" />
      </div>
      <div className="px-6 pb-6 pt-6">{children}</div>
    </div>
  );
}

/** The road to the reward: a dot per stamp, the next one breathing, a gift at the end. */
export function StampJourney({ current, total }: { current: number; total: number }): JSX.Element | null {
  if (total <= 0 || total > 30) return null;
  return (
    <div className="flex flex-wrap items-center gap-x-1.5 gap-y-2">
      {Array.from({ length: total }, (_, i) => {
        const done = i < current;
        const next = i === current;
        const last = i === total - 1;
        return (
          <span key={i} className="flex items-center gap-1.5">
            <span
              className={
                "ov-pop grid h-8 w-8 place-items-center rounded-full text-[13px] font-bold " +
                (done
                  ? "bg-[#b0894f] text-white"
                  : last
                    ? "bg-[#f6e7c6] border-2 border-dashed border-[#b0894f]/60" + (next ? " ov-breathe" : "")
                  : next
                    ? "ov-breathe bg-white text-[#b0894f] border-2 border-[#b0894f]"
                    : "bg-[#14271C]/[0.06] text-[#14271C]/30")
              }
              style={{ animationDelay: done ? `${0.2 + i * 0.07}s` : undefined }}
            >
              {last ? (done ? "🎉" : "🎁") : done ? "✓" : i + 1}
            </span>
            {!last ? <span className={"h-[2px] w-2 rounded " + (done ? "bg-[#b0894f]" : "bg-[#14271C]/10")} /> : null}
          </span>
        );
      })}
    </div>
  );
}

/** Confetti over an unlocked reward. Put inside a relative, overflow-hidden box. */
export function Confetti(): JSX.Element {
  const colors = ["#b0894f", "#e8c98f", "#14271C", "#e07a5f", "#81b29a", "#f2cc8f"];
  return (
    <span aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
      {Array.from({ length: 18 }, (_, i) => (
        <span
          key={i}
          className="ov-confetti absolute top-0 block h-2.5 w-1.5 rounded-[2px]"
          style={
            {
              left: `${(i * 37) % 100}%`,
              backgroundColor: colors[i % colors.length],
              animationDelay: `${(i * 0.29) % 3.2}s`,
              "--x": `${((i * 23) % 60) - 30}px`,
              "--r": `${180 + ((i * 97) % 540)}deg`,
            } as React.CSSProperties
          }
        />
      ))}
    </span>
  );
}
