import type { Card, Customer, MerchantBranding, MessageFeedItem, RfmOverview } from "@onusclub/shared";
import { apiFetch } from "@/lib/api";
import { requireSession } from "@/lib/session";
import { DashboardShell } from "../dashboard-shell";
import { AutomationToggle } from "./automation-toggle";
import { BroadcastComposer, type AudienceCounts } from "./broadcast-composer";
import { MessagesFeed } from "./messages-feed";
import { SweepTriggers } from "./sweep-triggers";

export const dynamic = "force-dynamic";

/**
 * Campaigns: free for every café (it used to sit behind a premium lock).
 *
 *   1. Send a message: who gets it, what it says, a live lock screen.
 *   2. Messages that send themselves: birthday and "we miss you".
 *   3. What you sent, with how many it reached.
 *
 * Audience counts come from data the dashboard already loads: active cards,
 * customers' birthdays, and the RFM segments. They are a guide on the Send
 * button; the api decides the real recipients when it runs.
 */

const SEGMENTS = ["champions", "promising", "new", "at_risk", "sleeping", "lost"] as const;

export default async function MessagesPage({
  searchParams,
}: {
  searchParams: { segment?: string };
}): Promise<JSX.Element> {
  // From the Overview's customer groups: preselect that group as the audience.
  const segment = (SEGMENTS as readonly string[]).includes(searchParams.segment ?? "")
    ? searchParams.segment
    : undefined;
  const { jwt, user, merchant, preferences, trial, aiDraftingAvailable } = await requireSession();

  const [{ items }, { cards }, { customers }] = await Promise.all([
    apiFetch<{ items: MessageFeedItem[] }>("/v1/messages", { jwt }),
    apiFetch<{ cards: Card[] }>("/v1/cards", { jwt }),
    apiFetch<{ customers: Customer[] }>("/v1/customers", { jwt }),
  ]);
  const [segments, branding] = await Promise.all([
    apiFetch<RfmOverview>("/v1/analytics/segments", { jwt }).catch(() => null),
    apiFetch<MerchantBranding>("/v1/me/branding", { jwt }).catch(() => null),
  ]);

  const activeHolders = new Set(cards.filter((c) => c.status === "active").map((c) => c.customerId));
  const month = new Date().getMonth() + 1;
  const seg = (s: (typeof SEGMENTS)[number]): number =>
    segments?.segments.find((x) => x.segment === s)?.customers ?? 0;
  const counts: AudienceCounts = {
    all: activeHolders.size,
    birthdays: customers.filter(
      (c) => activeHolders.has(c.id) && c.birthday && Number(c.birthday.slice(5, 7)) === month
    ).length,
    champions: seg("champions"),
    promising: seg("promising"),
    new: seg("new"),
    at_risk: seg("at_risk"),
    sleeping: seg("sleeping"),
    lost: seg("lost"),
  };

  return (
    <DashboardShell
      trial={trial}
      user={user}
      merchant={merchant}
      isPremium={preferences.isPremium}
      breadcrumb={merchant.businessName}
      title="Campaigns"
    >
      <div className="space-y-4">
        {/* 1. Send a message */}
        <section className="rounded-[32px] bg-white p-6 shadow-[0_40px_90px_-40px_rgba(13,28,19,0.3)] ring-1 ring-brand-green/5 sm:p-10">
          <p className="text-[12px] font-semibold uppercase tracking-[0.14em] text-brand-gold">Straight to their lock screen</p>
          <h2 className="mt-1 text-[26px] font-extrabold leading-tight tracking-[-0.02em] text-brand-green sm:text-[30px]">
            Send a message
          </h2>
          <p className="mt-2 max-w-xl text-[15px] leading-relaxed text-brand-olive">
            Everyone with your card gets it on their phone. No app, no email list, no SMS costs.
          </p>
          <div className="mt-8">
            <BroadcastComposer
              aiAvailable={aiDraftingAvailable}
              initialSegment={segment}
              businessName={merchant.businessName}
              logoUrl={branding?.logoUrl ?? null}
              counts={counts}
            />
          </div>
        </section>

        {/* 2. Automatic messages */}
        <section className="rounded-[28px] bg-white p-6 ring-1 ring-brand-green/10 sm:p-8">
          <AutomationToggle cronsEnabled={preferences.cronsEnabled} businessName={merchant.businessName} />
        </section>

        {/* 3. History */}
        <section className="rounded-[28px] bg-white p-6 ring-1 ring-brand-green/10 sm:p-8">
          <h2 className="text-[20px] font-extrabold tracking-tight text-brand-green">What you sent</h2>
          <p className="mt-1 text-[13px] text-brand-olive">Tap one to see who it reached, and resend to anyone it missed.</p>
          <div className="mt-4">
            <MessagesFeed initialItems={items} />
          </div>
        </section>

        {/* Local development only: run the daily sweeps now. */}
        {process.env.NODE_ENV !== "production" ? (
          <section className="rounded-[20px] border border-dashed border-brand-green/20 bg-brand-cream/40 p-5">
            <p className="text-[13px] font-semibold text-brand-green">Run the automatic messages now (development only)</p>
            <div className="mt-3">
              <SweepTriggers />
            </div>
          </section>
        ) : null}
      </div>
    </DashboardShell>
  );
}
