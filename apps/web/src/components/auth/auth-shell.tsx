import type { ReactNode } from "react";
import Image from "next/image";
import { Fraunces, Plus_Jakarta_Sans } from "next/font/google";
import { AuthShowcase } from "./auth-showcase";

// Layout for every signed-out page (login, signup, forgot/reset password),
// matching onusclub.com: a white card on cream, the animated wallet-pass
// panel on the left, the form on the right. On small screens the panel is
// hidden so the form is the first thing on the page.
//
// overflow: clip, not hidden, on the page: the waves are twice the screen
// wide, and an overflow:hidden box can still be scrolled sideways when a field
// autofocuses, which shifted the whole card off to the left.
//
// The marketing site's fonts are loaded here rather than in the root layout,
// so the dashboard itself does not download them.

const jakarta = Plus_Jakarta_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700", "800"],
  display: "swap",
});

// Italic only, for the gold accent word in headings.
const frauncesItalic = Fraunces({
  subsets: ["latin"],
  style: ["italic"],
  display: "swap",
});

export function AuthShell({
  eyebrow,
  title,
  accent,
  subtitle,
  children,
  footer,
  showcase = true,
}: {
  eyebrow: string;
  /** Plain part of the heading. */
  title: string;
  /** Gold italic part of the heading, after `title`. */
  accent?: string;
  subtitle?: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
  /** The wallet-pass panel; off for the small reset-password states. */
  showcase?: boolean;
}): JSX.Element {
  return (
    <main className={`${jakarta.className} relative min-h-screen bg-brand-cream [overflow:clip] px-4 py-6 sm:px-6 sm:py-10`}>
      {/* Soft flowing waves behind the card */}
      <div aria-hidden className="pointer-events-none absolute inset-x-0 top-[30%] h-[280px] opacity-[0.06]">
        <svg viewBox="0 0 2400 300" preserveAspectRatio="none" className="auth-wave-slow h-full w-[200%]" fill="none">
          <path
            d="M-300 150 C -200 280, -100 280, 0 150 C 100 20, 200 20, 300 150 C 400 280, 500 280, 600 150 C 700 20, 800 20, 900 150 C 1000 280, 1100 280, 1200 150 C 1300 20, 1400 20, 1500 150 C 1600 280, 1700 280, 1800 150 C 1900 20, 2000 20, 2100 150 C 2200 280, 2300 280, 2400 150 C 2500 20, 2600 20, 2700 150"
            stroke="#14271C"
            strokeWidth="40"
            vectorEffect="non-scaling-stroke"
          />
        </svg>
      </div>

      <div
        className={`relative mx-auto grid w-full gap-6 rounded-[32px] bg-white p-3 shadow-[0_40px_90px_-40px_rgba(13,28,19,0.35)] ring-1 ring-brand-green/5 sm:p-4 ${
          showcase ? "max-w-[1120px] lg:grid-cols-[1.05fr_1fr]" : "max-w-[520px]"
        }`}
      >
        {showcase ? (
          <div className="hidden lg:block">
            <AuthShowcase />
          </div>
        ) : null}

        <div className="flex flex-col px-5 py-8 sm:px-10 sm:py-10">
          <a href="https://onusclub.com" className="flex items-center gap-2.5 self-start">
            <Image src="/auth/logo.png" alt="" width={40} height={40} className="h-10 w-10" priority />
            <span className="text-[19px] font-bold tracking-tight text-brand-green">OnUsClub</span>
          </a>

          <div className="mt-10 sm:mt-12">
            <p className="text-[15px] font-semibold text-brand-gold">{eyebrow}</p>
            <h1 className="mt-2 text-[34px] font-extrabold leading-[1.05] tracking-[-0.03em] text-brand-green sm:text-[42px]">
              {title}
              {accent ? (
                <>
                  {" "}
                  <span className={`${frauncesItalic.className} font-normal text-brand-gold`}>{accent}</span>
                </>
              ) : null}
            </h1>
            {subtitle ? <p className="mt-3 text-[15px] leading-relaxed text-brand-olive">{subtitle}</p> : null}
          </div>

          <div className="mt-8">{children}</div>

          {footer ? <div className="mt-auto pt-8 text-center text-sm text-brand-olive">{footer}</div> : null}
        </div>
      </div>
    </main>
  );
}
