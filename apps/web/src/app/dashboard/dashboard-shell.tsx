import Link from "next/link";
import { redirect } from "next/navigation";
import type { ReactNode } from "react";
import type { Merchant, SessionUser, TrialStatus } from "@onusclub/shared";
import { DashboardNav } from "./dashboard-nav";
import { LogoutButton } from "./logout-button";
import { jakarta } from "@/components/brand/fonts";

interface Props {
  user: SessionUser;
  merchant: Merchant;
  // Per-page header bits. If omitted, no breadcrumb/title is rendered and
  // the page is expected to render its own.
  breadcrumb?: string;
  title?: string;
  /** Controls shown beside the title, e.g. the Overview's date range. */
  actions?: ReactNode;
  // Plan tag in the sidebar card. Optional — defaults to free tier copy.
  isPremium?: boolean;
  // Trial state. Optional so pages can adopt it independently; omitted means
  // no banner rather than an assumed-expired account.
  trial?: TrialStatus;
  // Renders a link through to the platform-admin surface. Advisory UI only:
  // /admin and /v1/admin both re-check the grant against the database, so a
  // forced `true` here buys nothing but a link that 404s.
  //
  // Passed from the Overview page only, rather than threaded through all
  // thirteen pages that render this shell. One entry point on the page every
  // owner lands on is enough for a link; /admin is reachable directly once
  // bookmarked, and the twelve extra prop drills would be noise.
  isPlatformAdmin?: boolean;
  children: ReactNode;
}

/**
 * Trial banner.
 *
 * Deliberately informational, not a wall. There is no billing yet (ROADMAP
 * item 9), so a merchant whose trial lapses has no way to pay even if they
 * want to — blocking them would just lose the account with nothing to convert
 * to. It also stays quiet for most of the trial: a countdown shown from day 14
 * is noise by day 3, so it only appears in the last week.
 */
function TrialBanner({ trial }: { trial: TrialStatus }): JSX.Element | null {
  if (trial.endsAt === null) return null;

  if (trial.expired) {
    return (
      <div className="rounded-card border border-amber-300 bg-amber-50 px-5 py-3 mb-6 flex flex-wrap items-center gap-x-3 gap-y-1">
        <span className="text-sm font-medium text-amber-900">Your trial has ended.</span>
        <span className="text-sm text-amber-800">
          Everything still works — get in touch to keep your account going.
        </span>
      </div>
    );
  }

  const days = trial.daysLeft ?? 0;
  if (days > 7) return null;

  return (
    <div className="rounded-card border border-brand-gold/40 bg-brand-gold/10 px-5 py-3 mb-6 flex flex-wrap items-center gap-x-3 gap-y-1">
      <span className="text-sm font-medium text-brand-green">
        {days === 0
          ? "Your trial ends today."
          : `${days} day${days === 1 ? "" : "s"} left in your trial.`}
      </span>
      <span className="text-sm text-brand-olive">Nothing stops working when it ends.</span>
    </div>
  );
}

export function DashboardShell({
  user,
  merchant,
  breadcrumb,
  title,
  actions,
  isPremium = false,
  trial,
  isPlatformAdmin = false,
  children,
}: Props): JSX.Element {
  // A café that has not been named yet (signup asks only for email and
  // password) goes to setup's first screen before anything else: every page
  // in here assumes a business name, and the public link and wallet passes
  // do not exist without one. The api enforces the same for programs.
  if (merchant.businessName === "") redirect("/dashboard/setup");

  const initials = (merchant.businessName || "OC")
    .split(/\s+/)
    .map((s) => s[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();
  return (
    // The website's typeface, like the signed-out pages and setup.
    <div className={`${jakarta.className} min-h-screen bg-[#fbfaf7] flex`}>
      {/* Sidebar */}
      <aside className="hidden md:flex w-[260px] shrink-0 bg-brand-green text-white flex-col">
        {/* Logo */}
        <div className="px-5 py-5 flex items-center gap-2.5">
          <div className="h-8 w-8 rounded-md bg-brand-gold flex items-center justify-center">
            <svg viewBox="0 0 20 20" fill="none" className="h-4 w-4">
              <path d="M4 10.5l3.5 3.5 8.5-8.5" stroke="#14271C" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </div>
          <span className="font-serif text-xl tracking-tight">OnUsClub</span>
        </div>

        {/* Nav */}
        <div className="flex-1 px-3 py-2 overflow-y-auto">
          <DashboardNav />
        </div>

        {/* Plan card */}
        <div className="m-3 p-4 rounded-card bg-white/5 border border-white/10">
          <p className="text-sm font-medium text-white">
            {isPremium ? "Pro plan" : "Free plan"}
          </p>
          <p className="text-xs text-white/60 mt-1 leading-relaxed">
            {isPremium
              ? "Premium features unlocked. Manage your plan anytime."
              : "Unlock campaigns, audience filters, and more."}
          </p>
          <Link
            href="/dashboard/team"
            className="mt-3 block text-center rounded-lg bg-brand-gold py-2 text-sm font-medium text-brand-green hover:bg-brand-gold-light transition-colors"
          >
            {isPremium ? "Manage plan" : "Upgrade"}
          </Link>
        </div>

        {isPlatformAdmin ? (
          <Link
            href="/admin"
            className="mx-3 mb-3 block text-center rounded-lg border border-amber-400/40 py-2 text-xs text-amber-300 hover:bg-white/5 transition-colors"
          >
            Platform admin
          </Link>
        ) : null}
      </aside>

      {/* Main column */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top bar */}
        <header className="bg-[#fbfaf7] px-6 md:px-8 pt-6 pb-5 flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
          {/* Styled like the dashboard on onusclub.com: café name small and
              spaced above a bold title, any page controls beside it. */}
          <div className="flex min-w-0 flex-wrap items-end gap-x-5 gap-y-3">
            <div className="min-w-0">
              {breadcrumb ? (
                <p className="truncate text-[12px] font-semibold uppercase tracking-[0.14em] text-brand-olive">
                  {breadcrumb}
                </p>
              ) : null}
              {title ? (
                <h1 className="mt-0.5 truncate text-[26px] font-extrabold tracking-[-0.02em] text-brand-green">
                  {title}
                </h1>
              ) : null}
            </div>
            {actions}
          </div>
          <div className="flex items-center gap-3 shrink-0">
            {/* Search — wired to customers list later */}
            <div className="hidden lg:flex items-center gap-2 rounded-full bg-white border border-brand-green/10 px-4 py-2 w-80">
              <svg viewBox="0 0 20 20" fill="none" className="h-4 w-4 text-brand-olive">
                <circle cx="9" cy="9" r="6" stroke="currentColor" strokeWidth="1.5" />
                <path d="M14 14l3 3" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
              </svg>
              <input
                type="search"
                placeholder="Search members…"
                className="flex-1 bg-transparent text-sm text-brand-green placeholder:text-brand-olive/70 focus:outline-none"
              />
            </div>
            {/* Merchant switcher (placeholder — single-merchant today) */}
            <button
              type="button"
              className="flex items-center gap-2 rounded-full bg-white border border-brand-green/10 pl-2 pr-3 py-1.5 text-sm text-brand-green"
              title={user.email}
            >
              <span className="h-7 w-7 rounded-md bg-brand-green text-white text-xs font-medium flex items-center justify-center">
                {initials}
              </span>
              <span className="font-medium hidden sm:inline">{merchant.businessName}</span>
              <svg viewBox="0 0 20 20" fill="none" className="h-4 w-4 text-brand-olive">
                <path d="M6 8l4 4 4-4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </button>
            <LogoutButton />
          </div>
        </header>

        {/* Page content */}
        <main className="flex-1 px-6 md:px-8 pb-10">
          {trial ? <TrialBanner trial={trial} /> : null}
          {children}
        </main>
      </div>
    </div>
  );
}
