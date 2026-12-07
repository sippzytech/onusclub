import Link from "next/link";
import { redirect } from "next/navigation";
import type { ReactNode } from "react";
import type { Merchant, SessionUser, TrialStatus } from "@onusclub/shared";
import { DashboardNav } from "./dashboard-nav";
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

  return (
    // The website's typeface and page colour, with its menu bar on top.
    <div className={`${jakarta.className} min-h-screen bg-[#fbfaf7]`}>
      <DashboardNav
        businessName={merchant.businessName}
        userName={user.name}
        email={user.email}
        isPremium={isPremium}
        isPlatformAdmin={isPlatformAdmin}
      />

      <div className="mx-auto max-w-[1180px] px-4 pb-12 sm:px-6">
        {/* Styled like the dashboard on onusclub.com: café name small and
            spaced above a bold title, page controls on the right. */}
        {breadcrumb || title || actions ? (
          <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3 pb-5 pt-8">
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
        ) : (
          <div className="pt-8" />
        )}

        <main>
          {trial ? <TrialBanner trial={trial} /> : null}
          {children}
        </main>
      </div>
    </div>
  );
}
