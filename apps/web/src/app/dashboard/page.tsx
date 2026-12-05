import Link from "next/link";
import {
  centsToEuroString,
  type ActivityEvent,
  type AnalyticsDetail,
  type AnalyticsOverview,
  type RfmOverview,
  type RfmSegment,
  type Card,
  type Customer,
  type Program,
  type EmailHealth,
  type MerchantBranding,
} from "@onusclub/shared";
import { apiFetch } from "@/lib/api";
import { requireSession } from "@/lib/session";
import { DashboardShell } from "./dashboard-shell";
import { EmailHealthBanner } from "./email-health-banner";
import { OnboardingChecklist } from "./onboarding-checklist";
import { OverviewBoard, type OverviewData } from "./overview-board";
import { OverviewActions } from "./overview-actions";

export const dynamic = "force-dynamic";

// What each event looks like in the feed. Stamps and points transactions are
// the everyday traffic; signup and expire are rarer but worth surfacing —
// an owner wants to see a new member land.
function describeEvent(e: ActivityEvent): { label: string; tone: string } {
  switch (e.eventType) {
    case "stamp":
      return { label: "+1 stamp", tone: "text-brand-green" };
    case "points_add":
      return { label: "Points transaction", tone: "text-brand-green" };
    case "redeem":
      return { label: "Reward redeemed", tone: "text-emerald-700" };
    case "signup":
      return { label: "Joined", tone: "text-brand-gold" };
    case "expire":
      return { label: "Expired", tone: "text-brand-olive" };
    case "manual_adjust":
      // OnUsClub support changed this card's balance by hand. Surfaced in the
      // merchant's own feed on purpose: an operator altering a café's data
      // invisibly is the real risk in that feature, so it cannot be invisible.
      // The reason is in the event's note, shown on the card's timeline.
      return { label: "Adjusted by OnUsClub", tone: "text-amber-700" };
    default:
      return { label: e.eventType.replace(/_/g, " "), tone: "text-brand-olive" };
  }
}

const RANGES = [
  { value: "7d", label: "7 days", days: 7 },
  { value: "30d", label: "30 days", days: 30 },
  { value: "90d", label: "90 days", days: 90 },
] as const;
type OverviewRange = (typeof RANGES)[number]["value"];

// Same four groups, and the same colours, as the dashboard on onusclub.com.
const SEGMENT_CHIPS: { segment: RfmSegment; label: string; cls: string }[] = [
  { segment: "champions", label: "Champions", cls: "bg-[#2f6b4c] text-white" },
  { segment: "promising", label: "Promising", cls: "bg-[#D6E6CF] text-brand-green" },
  { segment: "at_risk", label: "At risk", cls: "bg-[#f3d9a4] text-[#7a5414]" },
  { segment: "sleeping", label: "Sleeping", cls: "bg-brand-green/10 text-brand-green" },
];

function timeAgo(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime();
  const m = Math.floor(diff / 60_000);
  if (m < 1) return "now";
  if (m < 60) return `${m} min ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h} hr ago`;
  const d = Math.floor(h / 24);
  return `${d} day${d === 1 ? "" : "s"} ago`;
}

/**
 * The hours to draw: the span that had visits, widened to at least ten bars
 * so a café with one busy hour still reads as a chart. 8–17 before any visit.
 */
function hourWindow(hours: { hour: number; visits: number }[]): { h: string; v: number }[] {
  const byHour = new Map(hours.map((x) => [x.hour, x.visits]));
  const busy = hours.filter((x) => x.visits > 0).map((x) => x.hour);
  let from = busy.length ? Math.min(...busy) : 8;
  let to = busy.length ? Math.max(...busy) : 17;
  while (to - from < 9) {
    if (from > 0) from -= 1;
    if (to - from < 9 && to < 23) to += 1;
    if (from === 0 && to === 23) break;
  }
  const out: { h: string; v: number }[] = [];
  for (let h = from; h <= to; h += 1) out.push({ h: String(h), v: byHour.get(h) ?? 0 });
  return out;
}

export default async function DashboardPage({
  searchParams,
}: {
  searchParams: { range?: string };
}): Promise<JSX.Element> {
  const { jwt, user, merchant, preferences, trial, isPlatformAdmin, publicSlug } =
    await requireSession();
  const range: OverviewRange =
    RANGES.find((r) => r.value === searchParams.range)?.value ?? "30d";
  const rangeInfo = RANGES.find((r) => r.value === range) ?? RANGES[1];

  const [{ programs }, { customers }, { cards }] = await Promise.all([
    apiFetch<{ programs: Program[] }>("/v1/programs", { jwt }),
    apiFetch<{ customers: Customer[] }>("/v1/customers", { jwt }),
    apiFetch<{ cards: Card[] }>("/v1/cards", { jwt }),
  ]);

  // Each allowed to fail on its own: analytics depends on later migrations,
  // and one failing query must never turn the whole Overview into a 500
  // (learned the hard way when these were in the Promise.all above).
  const [overview, detail, segments, emailHealth, branding] = await Promise.all([
    apiFetch<AnalyticsOverview>("/v1/analytics/overview", { jwt }).catch(() => null),
    apiFetch<AnalyticsDetail>(`/v1/analytics/detail?range=${range}`, { jwt }).catch(() => null),
    apiFetch<RfmOverview>("/v1/analytics/segments", { jwt }).catch(() => null),
    apiFetch<EmailHealth>("/v1/me/email-health", { jwt }).catch(() => null),
    apiFetch<MerchantBranding>("/v1/me/branding", { jwt }).catch(() => null),
  ]);

  const webBase = process.env.NEXT_PUBLIC_WEB_BASE?.replace(/\/$/, "") ?? "http://localhost:3001";
  const currency = detail?.currencyCode ?? overview?.currencyCode ?? "EUR";
  const money = (cents: number): string => centsToEuroString(cents, currency);

  const totalStamps = cards.reduce((acc, c) => {
    const state = (c.cardState ?? {}) as { total_lifetime?: number };
    return acc + (state.total_lifetime ?? 0);
  }, 0);
  const totalRewards = cards.reduce((acc, c) => {
    const state = (c.cardState ?? {}) as { rewards_redeemed?: number };
    return acc + (state.rewards_redeemed ?? 0);
  }, 0);
  const newThisMonth = customers.filter(
    (c) => Date.now() - new Date(c.createdAt).getTime() < 30 * 86_400_000
  ).length;
  // "Stamps" only when every offer is a stamp card; points visits are not stamps.
  const allStamp = programs.length > 0 && programs.every((p) => p.programType === "stamp");

  // Trend: second half of the period against the first half. Shown only when
  // the first half had visits, so a café's first week never reads "+∞%".
  const series = detail?.series.map((d) => d.visits) ?? [];
  const half = Math.floor(series.length / 2);
  const firstHalf = series.slice(0, half).reduce((a, b) => a + b, 0);
  const secondHalf = series.slice(series.length - half).reduce((a, b) => a + b, 0);
  const change = firstHalf > 0 ? Math.round(((secondHalf - firstHalf) / firstHalf) * 100) : null;

  const hours = hourWindow(detail?.hours ?? []);
  const peak = (detail?.hours ?? []).reduce<{ hour: number; visits: number } | null>(
    (best, x) => (x.visits > 0 && (!best || x.visits > best.visits) ? x : best),
    null
  );
  const seen = (detail?.newCards ?? 0) + (detail?.returningCards ?? 0);
  const segCount = (s: RfmSegment): number =>
    segments?.segments.find((x) => x.segment === s)?.customers ?? 0;

  const data: OverviewData = {
    rangeLabel: `last ${rangeInfo.days} days`,
    currency,
    stats: [
      { label: "Active members", value: customers.length, note: `+${newThisMonth} this month` },
      detail
        ? {
            label: allStamp ? "Stamps issued" : "Visits",
            value: detail.totalVisits,
            note: `last ${rangeInfo.days} days`,
          }
        : { label: allStamp ? "Stamps issued" : "Visits", value: totalStamps, note: "all time" },
      { label: "Rewards redeemed", value: totalRewards, note: "all time" },
      {
        label: "Revenue",
        value: detail?.totalRevenueCents ?? 0,
        money: true,
        note:
          detail?.aovCents != null
            ? `avg sale ${money(detail.aovCents)}`
            : "add the amount when you scan",
      },
    ],
    trend: series,
    trendChange: change === null ? null : `${change >= 0 ? "+" : ""}${change}%`,
    hours,
    peakLabel: peak ? `${peak.hour}:00` : null,
    returningShare: seen > 0 ? (detail?.returningCards ?? 0) / seen : null,
    segments: SEGMENT_CHIPS.map((c) => ({ label: c.label, n: segCount(c.segment), cls: c.cls })),
    atRisk: segCount("at_risk"),
    feed: (overview?.recentEvents ?? []).slice(0, 5).map((e) => ({
      id: e.id,
      cardId: e.cardId,
      who: e.customerName ?? "Member",
      what: describeEvent(e).label,
      right: e.amountCents !== null ? money(e.amountCents) : timeAgo(e.createdAt),
    })),
  };

  return (
    <DashboardShell
      trial={trial}
      user={user}
      merchant={merchant}
      isPremium={preferences.isPremium}
      isPlatformAdmin={isPlatformAdmin}
      breadcrumb={merchant.businessName}
      title="Overview"
      actions={
        <nav aria-label="Date range" className="flex rounded-full bg-brand-green/[0.06] p-1 text-[12px] font-semibold">
          {RANGES.map((r) => (
            <Link
              key={r.value}
              href={r.value === "30d" ? "/dashboard" : `/dashboard?range=${r.value}`}
              aria-current={r.value === range ? "page" : undefined}
              className={`rounded-full px-3 py-1.5 transition-colors ${
                r.value === range ? "bg-brand-green text-brand-cream" : "text-brand-green/60 hover:text-brand-green"
              }`}
            >
              {r.label}
            </Link>
          ))}
        </nav>
      }
    >
      <div className="space-y-4">
        <EmailHealthBanner health={emailHealth} />

        {/* What staff do all day at the counter, first. */}
        <OverviewActions
          publicUrl={publicSlug ? `${webBase}/m/${publicSlug}` : null}
          businessName={merchant.businessName}
          logoUrl={branding?.logoUrl ?? null}
          todayVisits={detail ? (detail.series[detail.series.length - 1]?.visits ?? 0) : null}
        />

        {/* First, above the numbers: a café with nothing set up needs the
            next step, not empty charts. */}
        <OnboardingChecklist
          state={{
            hasProgram: programs.length > 0,
            // ⚠️ Logo ONLY, deliberately not brand colour: brand_color
            // defaults to '#000000', so it is never null and says nothing
            // about whether anyone chose it.
            hasBranding: Boolean(branding?.logoUrl),
            hasCustomer: customers.length > 0,
            hasScan: totalStamps > 0,
            publicSlug,
            webBase,
          }}
        />

        {detail === null ? (
          <div className="rounded-2xl border border-amber-300 bg-amber-50 px-5 py-4 text-sm text-amber-900">
            <span className="font-semibold">Charts are unavailable right now.</span> Usually a
            deploy is still finishing. Members and rewards below are live.
          </div>
        ) : null}

        <OverviewBoard data={data} />
      </div>
    </DashboardShell>
  );
}
