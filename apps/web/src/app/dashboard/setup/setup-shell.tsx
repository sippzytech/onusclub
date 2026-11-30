import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";
import { frauncesItalic, jakarta } from "@/components/brand/fonts";

/**
 * The frame around first-run setup: progress, one step, one way forward.
 *
 * Deliberately NOT `DashboardShell`. The whole point is that the nine-item
 * sidebar is not shown yet — an owner who has made no decisions does not
 * need Analytics, Campaigns and Team competing for attention with the one
 * thing he is meant to do. He gets them the moment setup is done, or the
 * moment he asks for them.
 *
 * ⚠️ The escape hatch is not optional. Trapping someone in a wizard is a
 * worse confusion than the crowded dashboard this replaced, and the Overview
 * checklist covers anyone who leaves early. The one exception is a café with
 * no name yet: every way out would bounce straight back to the business
 * step, so none is offered and the form's own button is the way forward.
 *
 * Styled like onusclub.com and the signed-out pages an owner has just come
 * from: cream page, flowing wave, a big heading with a gold italic accent,
 * named progress, and the step itself on a white card.
 */

const STEP_TITLES = ["Your business", "Your offer", "Your card", "Your first customer"] as const;

export function SetupShell({
  businessName,
  step,
  completed,
  total,
  done,
  allDone,
  children,
}: {
  businessName: string;
  step: number;
  completed: number;
  total: number;
  done: boolean[];
  allDone: boolean;
  children: ReactNode;
}): JSX.Element {
  const next = step + 1;
  const prev = step - 1;
  const unnamed = businessName === "";

  return (
    <div className={`${jakarta.className} relative min-h-screen bg-brand-cream [overflow:clip]`}>
      {/* Soft flowing wave behind everything */}
      <div aria-hidden className="pointer-events-none absolute inset-x-0 top-[26%] h-[260px] opacity-[0.06]">
        <svg viewBox="0 0 2400 300" preserveAspectRatio="none" className="auth-wave-slow h-full w-[200%]" fill="none">
          <path
            d="M-300 150 C -200 280, -100 280, 0 150 C 100 20, 200 20, 300 150 C 400 280, 500 280, 600 150 C 700 20, 800 20, 900 150 C 1000 280, 1100 280, 1200 150 C 1300 20, 1400 20, 1500 150 C 1600 280, 1700 280, 1800 150 C 1900 20, 2000 20, 2100 150 C 2200 280, 2300 280, 2400 150 C 2500 20, 2600 20, 2700 150"
            stroke="#14271C"
            strokeWidth="40"
            vectorEffect="non-scaling-stroke"
          />
        </svg>
      </div>

      <div className="relative mx-auto max-w-5xl px-4 pb-16 pt-6 sm:px-6 sm:pt-8">
        {/* Top bar */}
        <div className="flex items-center justify-between gap-4">
          <span className="flex min-w-0 items-center gap-2.5">
            <Image src="/auth/logo.png" alt="OnUsClub" width={40} height={40} className="h-10 w-10 shrink-0" priority />
            <span className="truncate text-[15px] font-semibold text-brand-green">{businessName || "OnUsClub"}</span>
          </span>
          {unnamed ? null : (
            <Link
              href="/dashboard"
              className="shrink-0 text-sm font-semibold text-brand-olive underline-offset-4 hover:text-brand-green hover:underline"
            >
              {allDone ? "Go to my dashboard" : "Skip for now"}
            </Link>
          )}
        </div>

        <header className="mt-10 sm:mt-14">
          <p className="text-[15px] font-semibold text-brand-gold">
            {allDone ? "Setup complete" : `Step ${step + 1} of ${total}`}
          </p>
          {/* Plain apostrophes: these are JS strings, not JSX text, so an
              &apos; entity would be printed literally. */}
          <h1 className="mt-2 text-[34px] font-extrabold leading-[1.05] tracking-[-0.03em] text-brand-green sm:text-[46px]">
            {allDone ? "You’re all" : "Let’s get you"}{" "}
            <span className={`${frauncesItalic.className} font-normal text-brand-gold`}>
              {allDone ? "set." : "set up."}
            </span>
          </h1>
          <p className="mt-3 text-[15px] text-brand-olive">
            {allDone
              ? "Everything is ready. You can change any of it later."
              : "A few short steps. You can change everything later."}
          </p>
        </header>

        {/* Progress: one named segment per step. Scrolls in one row on a
            phone instead of wrapping. */}
        <ol className="-mx-4 mt-8 flex gap-3 overflow-x-auto px-4 pb-1 [scrollbar-width:none] sm:mx-0 sm:grid sm:grid-cols-4 sm:overflow-visible sm:px-0 [&::-webkit-scrollbar]:hidden">
          {STEP_TITLES.map((title, i) => {
            const isCurrent = i === step;
            const isDone = done[i] === true;
            const reachable = !unnamed || i === 0;
            const inner = (
              <>
                <span
                  className={`block h-1.5 rounded-full transition-colors ${
                    isDone ? "bg-brand-gold" : isCurrent ? "bg-brand-green" : "bg-brand-green/10"
                  }`}
                />
                <span
                  className={`mt-2.5 flex items-center gap-1.5 whitespace-nowrap text-[13px] font-semibold ${
                    isCurrent ? "text-brand-green" : "text-brand-olive"
                  }`}
                >
                  <span
                    aria-hidden="true"
                    className={`grid h-5 w-5 place-items-center rounded-full text-[11px] ${
                      isDone
                        ? "bg-brand-gold text-white"
                        : isCurrent
                          ? "bg-brand-green text-white"
                          : "bg-brand-green/10 text-brand-olive"
                    }`}
                  >
                    {isDone ? "✓" : i + 1}
                  </span>
                  {title}
                </span>
              </>
            );
            return (
              <li key={title} className="min-w-[150px] shrink-0 sm:min-w-0">
                {reachable ? (
                  <Link
                    href={`/dashboard/setup?step=${i}`}
                    aria-current={isCurrent ? "step" : undefined}
                    className="block"
                  >
                    {inner}
                  </Link>
                ) : (
                  <span className="block opacity-60">{inner}</span>
                )}
              </li>
            );
          })}
        </ol>
        <p className="sr-only">
          {completed} of {total} steps done
        </p>

        <main className="mt-8 rounded-[32px] bg-white p-6 shadow-[0_40px_90px_-40px_rgba(13,28,19,0.3)] ring-1 ring-brand-green/5 sm:p-10">
          {children}
        </main>

        {/* Navigation. The forward control is the point of the screen: the
            previous version ended at a Save button and left the owner with no
            idea what came next. */}
        {unnamed ? null : (
          <nav className="mt-6 flex flex-wrap items-center justify-between gap-3">
            <div>
              {step > 0 ? (
                <Link
                  href={`/dashboard/setup?step=${prev}`}
                  className="inline-flex h-11 items-center rounded-full px-4 text-sm font-semibold text-brand-olive hover:bg-white hover:text-brand-green"
                >
                  ← Back
                </Link>
              ) : null}
            </div>
            <Link
              href={step < total - 1 ? `/dashboard/setup?step=${next}` : "/dashboard"}
              className="inline-flex h-12 items-center rounded-full bg-brand-green px-7 text-[15px] font-semibold text-white transition-colors hover:bg-brand-green-deep"
            >
              {step < total - 1 ? (done[step] === true ? "Next step →" : "Skip this step →") : "Finish →"}
            </Link>
          </nav>
        )}
      </div>
    </div>
  );
}
