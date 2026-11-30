"use client";

import { useEffect, useState } from "react";

// The dark panel beside the sign-in and sign-up forms: a fanned stack of
// wallet passes with the front one filling stamp by stamp, a lock-screen
// banner for each stamp, and a dashboard tile. No animation library: plain
// React state plus the CSS keyframes in globals.css (auth-*), all of which
// switch off under prefers-reduced-motion.

const STAMPS = 6;
// Steps: 0..6 stamps, then hold the full card, then start again.
const STEP_MS = 1900;
const STEPS = STAMPS + 3;

function Cup({ color }: { color: string }): JSX.Element {
  return (
    <svg viewBox="0 0 24 24" className="h-[55%] w-[55%]" aria-hidden>
      <path d="M5.5 7h10v6a5 5 0 0 1-10 0z" fill={color} />
      <path d="M15.5 8.5h1.25a2.75 2.75 0 0 1 0 5.5H15.5" fill="none" stroke={color} strokeWidth="1.7" />
      <rect x="3.8" y="19" width="13.4" height="1.9" rx="0.95" fill={color} />
    </svg>
  );
}

function Pass({
  name,
  letter,
  strip,
  bg,
  filled,
  total,
  gold,
  compact = false,
}: {
  name: string;
  letter: string;
  strip: string;
  bg: string;
  filled: number;
  total: number;
  gold: string;
  /** Header and strip only, for the passes peeking out behind. */
  compact?: boolean;
}): JSX.Element {
  return (
    <div className="overflow-hidden rounded-2xl shadow-[0_24px_50px_-20px_rgba(0,0,0,0.6)]" style={{ backgroundColor: bg }}>
      <div className="flex items-center gap-2.5 px-4 py-3">
        <span className="grid h-7 w-7 place-items-center rounded-md bg-white font-serif text-[14px]" style={{ color: bg }}>
          {letter}
        </span>
        <span className="text-[15px] font-semibold text-white">{name}</span>
      </div>
      <div
        className="relative grid aspect-[375/150] place-content-center gap-2 bg-cover bg-center"
        style={{ backgroundImage: `linear-gradient(rgba(0,0,0,.3),rgba(0,0,0,.3)),url(${strip})` }}
      >
        {[0, 1].map((row) => (
          <div key={row} className="flex justify-center gap-2.5">
            {Array.from({ length: total / 2 }, (_, c) => {
              const i = row * (total / 2) + c;
              const on = i < filled;
              return (
                <span key={i} className="relative grid h-9 w-9 place-items-center rounded-full border-2 border-white/30 bg-black/40">
                  {on ? (
                    <span className="auth-pop absolute inset-0 grid place-items-center rounded-full" style={{ backgroundColor: gold }}>
                      <Cup color={bg} />
                    </span>
                  ) : (
                    <Cup color="rgba(255,255,255,0.35)" />
                  )}
                </span>
              );
            })}
          </div>
        ))}
      </div>
      <div className={compact ? "hidden" : "flex justify-between px-4 pb-4 pt-3 text-white"}>
        <span>
          <span className="block text-[10px] font-semibold uppercase tracking-wide opacity-70">
            {filled >= total ? "Reward ready" : "Full card"}
          </span>
          <span className="text-[15px]">Free filter coffee</span>
        </span>
        <span className="text-right">
          <span className="block text-[10px] font-semibold uppercase tracking-wide opacity-70">1 stamp per visit</span>
          <span className="text-[15px]">Emma</span>
        </span>
      </div>
    </div>
  );
}

export function AuthShowcase(): JSX.Element {
  const [step, setStep] = useState(4);
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const id = setInterval(() => setStep((s) => (s + 1) % STEPS), STEP_MS);
    return () => clearInterval(id);
  }, []);
  const filled = Math.min(step, STAMPS);
  const full = filled === STAMPS;

  return (
    <div className="relative flex h-full min-h-[560px] items-center justify-center overflow-hidden rounded-[28px] bg-brand-green">
      {/* Endless gold wave, one continuous path sliding by a whole period */}
      <div aria-hidden className="pointer-events-none absolute inset-x-0 top-[18%] h-[220px] opacity-25">
        <svg viewBox="0 0 2400 300" preserveAspectRatio="none" className="auth-wave h-full w-[200%]" fill="none">
          <path
            d="M-300 150 C -200 280, -100 280, 0 150 C 100 20, 200 20, 300 150 C 400 280, 500 280, 600 150 C 700 20, 800 20, 900 150 C 1000 280, 1100 280, 1200 150 C 1300 20, 1400 20, 1500 150 C 1600 280, 1700 280, 1800 150 C 1900 20, 2000 20, 2100 150 C 2200 280, 2300 280, 2400 150 C 2500 20, 2600 20, 2700 150"
            stroke="#B0894F"
            strokeWidth="34"
            vectorEffect="non-scaling-stroke"
          />
        </svg>
      </div>
      <div aria-hidden className="pointer-events-none absolute -bottom-32 -right-24 h-80 w-80 rounded-full bg-[radial-gradient(circle,rgba(176,137,79,0.35),transparent_65%)]" />

      <div className="relative mt-10 w-[300px] sm:w-[330px]">
        {/* Passes behind, fanned out */}
        <div className="absolute -left-10 -top-14 w-full -rotate-[9deg] opacity-90">
          <Pass name="The Barbers" letter="T" strip="/auth/barber-strip.jpg" bg="#1C1C1E" filled={3} total={6} gold="#B0B5BD" compact />
        </div>
        <div className="absolute -right-10 -top-8 w-full rotate-[7deg] opacity-95">
          <Pass name="Gelato Bianco" letter="G" strip="/auth/gelato-strip.jpg" bg="#7a3b52" filled={4} total={6} gold="#E36588" compact />
        </div>
        {/* Front pass, filling */}
        <div className="relative">
          <Pass name="Café Bloom" letter="B" strip="/auth/cafe-strip.jpg" bg="#14271C" filled={filled} total={STAMPS} gold="#C8A24A" />
        </div>

        {/* Lock-screen banner, a fresh one for each stamp */}
        {filled > 0 ? (
          <div key={filled} className="auth-banner absolute -right-10 top-[44%] z-10 w-[240px] rounded-2xl bg-white/95 p-3 shadow-xl sm:-right-16">
            <div className="flex gap-2.5">
              <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-brand-green font-serif text-[14px] text-brand-cream">B</span>
              <span className="min-w-0 leading-snug">
                <span className="flex justify-between text-[11px] text-brand-olive">
                  <span className="font-semibold text-brand-green">Café Bloom</span>
                  <span>now</span>
                </span>
                <span className="block text-[13px] font-semibold text-brand-green">
                  {full ? "🎉 Your free coffee is ready" : `☕ Stamp added · ${filled} of ${STAMPS}`}
                </span>
              </span>
            </div>
          </div>
        ) : null}

        {/* Dashboard tile */}
        <div className="absolute -bottom-12 -left-8 w-[190px] rounded-2xl bg-brand-gold p-4 text-brand-green shadow-xl sm:-left-14">
          <span className="block text-[12px] font-semibold opacity-80">Regulars this month</span>
          <span className="mt-0.5 flex items-baseline gap-2">
            <span className="text-[28px] font-extrabold tracking-tight">248</span>
            <span className="rounded-full bg-brand-green px-2 py-0.5 text-[11px] font-semibold text-brand-cream">↑ 18%</span>
          </span>
        </div>
      </div>
    </div>
  );
}
