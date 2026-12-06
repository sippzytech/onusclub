"use client";

import Link from "next/link";
import { useState } from "react";

/**
 * "View more details" on the Overview: what used to be the Analytics tab, in
 * the Overview's style. Only what the Overview does not already show:
 * revenue over the period, the six customer groups explained (with what each
 * spent and a way to message them), and the top customers.
 *
 * Closed by default; /dashboard/analytics redirects here with it open.
 */

export interface DetailSegment {
  id: string;
  label: string;
  n: number;
  spend: string;
  /** 0..1 of the largest group, for the bar. */
  share: number;
  text: string;
  /** Tailwind classes for the group's colour. */
  tone: string;
  bar: string;
}

export interface DetailTop {
  key: string;
  name: string;
  value: string;
  /** Opens the customer's panel on the Customers page, when known. */
  customerId: string | null;
}

export interface OverviewDetailsData {
  rangeLabel: string;
  revenue: number[];
  revenueTotal: string;
  avgSale: string | null;
  segments: DetailSegment[];
  classified: number;
  topVisits: DetailTop[];
  topSpend: DetailTop[];
}

function RevenueLine({ data }: { data: number[] }): JSX.Element {
  const max = Math.max(1, ...data);
  const n = Math.max(2, data.length);
  const pts = (data.length > 1 ? data : [0, 0]).map((v, i) => [(i / (n - 1)) * 300, 100 - (v / max) * 86] as const);
  const line = pts.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)} ${y.toFixed(1)}`).join(" ");
  return (
    <svg viewBox="0 0 300 104" className="h-32 w-full" preserveAspectRatio="none" aria-hidden>
      <defs>
        <linearGradient id="ovRevFill" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor="#14271C" stopOpacity="0.18" />
          <stop offset="1" stopColor="#14271C" stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={`${line} L300 104 L0 104Z`} fill="url(#ovRevFill)" className="ov-fade" style={{ animationDelay: "0.6s" }} />
      <path d={line} fill="none" stroke="#14271C" strokeWidth="1.8" strokeLinejoin="round" strokeLinecap="round" pathLength={1} className="ov-draw" />
    </svg>
  );
}

function TopList({ title, items }: { title: string; items: DetailTop[] }): JSX.Element {
  return (
    <div className="rounded-2xl bg-white p-4 ring-1 ring-brand-green/10">
      <div className="text-[14px] font-bold text-brand-green">{title}</div>
      {items.length === 0 ? (
        <p className="mt-3 text-[12.5px] text-brand-olive">Nobody yet in this period.</p>
      ) : (
        <ol className="mt-2">
          {items.map((t, i) => {
            const row = (
              <>
                <span className="flex min-w-0 items-center gap-3">
                  <span className={`grid h-6 w-6 shrink-0 place-items-center rounded-full text-[11px] font-bold ${i === 0 ? "bg-brand-gold text-brand-green" : "bg-brand-cream text-brand-olive"}`}>
                    {i + 1}
                  </span>
                  <span className="truncate font-semibold text-brand-green">{t.name}</span>
                </span>
                <span className="shrink-0 tabular-nums text-brand-olive">{t.value}</span>
              </>
            );
            return (
              <li key={t.key} className="ov-rise border-b border-brand-green/5 last:border-0" style={{ animationDelay: `${0.1 + i * 0.05}s` }}>
                {t.customerId ? (
                  <Link href={`/dashboard/customers?open=${t.customerId}`} className="flex items-center justify-between gap-3 py-2 text-[13px] hover:underline underline-offset-2">
                    {row}
                  </Link>
                ) : (
                  <div className="flex items-center justify-between gap-3 py-2 text-[13px]">{row}</div>
                )}
              </li>
            );
          })}
        </ol>
      )}
    </div>
  );
}

export function OverviewDetails({ data, startOpen }: { data: OverviewDetailsData; startOpen: boolean }): JSX.Element {
  const [open, setOpen] = useState(startOpen);
  const [openGroup, setOpenGroup] = useState<string | null>(null);

  return (
    <div id="details" className="scroll-mt-28">
      <div className="flex justify-center pt-2">
        <button
          type="button"
          aria-expanded={open}
          onClick={() => setOpen((o) => !o)}
          className="inline-flex h-11 items-center gap-2 rounded-full bg-white px-6 text-[14px] font-semibold text-brand-green ring-1 ring-brand-green/15 transition-colors hover:ring-brand-green/40"
        >
          {open ? "Hide details" : "View more details"}
          <svg viewBox="0 0 20 20" fill="none" className={`h-4 w-4 transition-transform ${open ? "rotate-180" : ""}`} aria-hidden>
            <path d="M6 8l4 4 4-4" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </button>
      </div>

      {open ? (
        <div className="mt-4 grid gap-3">
          {/* Revenue */}
          <div className="ov-rise rounded-2xl bg-white p-4 ring-1 ring-brand-green/10">
            <div className="flex flex-wrap items-baseline justify-between gap-3">
              <div className="text-[14px] font-bold text-brand-green">Revenue</div>
              <div className="text-[12px] text-brand-olive">
                {data.rangeLabel} · <span className="font-semibold text-brand-green">{data.revenueTotal}</span>
                {data.avgSale ? <> · avg sale {data.avgSale}</> : null}
              </div>
            </div>
            <div className="mt-3">
              <RevenueLine data={data.revenue} />
            </div>
            {data.revenue.every((v) => v === 0) ? (
              <p className="mt-1 text-[12px] text-brand-olive">No sale amounts yet. Add the amount when you stamp a card and it shows here.</p>
            ) : null}
          </div>

          {/* The six groups, explained */}
          <div className="ov-rise rounded-2xl bg-white p-4 ring-1 ring-brand-green/10" style={{ animationDelay: "0.08s" }}>
            <div className="flex flex-wrap items-baseline justify-between gap-3">
              <div className="text-[14px] font-bold text-brand-green">Customer groups</div>
              <div className="text-[12px] text-brand-olive">{data.classified} customers with at least one visit</div>
            </div>
            <p className="mt-1 text-[12px] text-brand-olive">
              From when each customer last came in and how often. Tap one to see what it means.
            </p>
            {/* Compact: six tiles, the chosen one explained underneath. */}
            <ul className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3">
              {data.segments.map((g) => {
                const on = openGroup === g.id;
                return (
                  <li key={g.id}>
                    <button
                      type="button"
                      aria-pressed={on}
                      onClick={() => setOpenGroup(on ? null : g.id)}
                      className={`w-full rounded-xl px-3 py-2.5 text-left ring-1 transition-shadow ${g.tone} ${
                        on ? "shadow-[0_0_0_2px_#14271C]" : "hover:ring-brand-green/30"
                      }`}
                    >
                      <span className="flex items-center gap-1.5 text-[12px] font-semibold">
                        <span className={`h-2 w-2 rounded-full ${g.bar}`} aria-hidden />
                        {g.label}
                      </span>
                      <span className="mt-0.5 flex items-baseline justify-between gap-2">
                        <span className="text-[20px] font-extrabold leading-tight tabular-nums">{g.n}</span>
                        <span className="truncate text-[11.5px] tabular-nums opacity-75">{g.spend}</span>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
            {(() => {
              const g = data.segments.find((x) => x.id === openGroup);
              return g ? (
                <div className="ov-rise mt-2 flex flex-wrap items-center justify-between gap-3 rounded-xl bg-brand-cream/60 px-3.5 py-2.5 text-[12.5px] text-brand-green">
                  <span>
                    <span className="font-semibold">{g.label}:</span> {g.text}
                  </span>
                  {g.n > 0 ? (
                    <Link
                      href={`/dashboard/messages?segment=${g.id}`}
                      className="shrink-0 rounded-full bg-brand-green px-3.5 py-1.5 text-[12px] font-semibold text-brand-cream hover:bg-brand-green-deep"
                    >
                      Message them →
                    </Link>
                  ) : null}
                </div>
              ) : null;
            })()}
          </div>

          {/* Top customers */}
          <div className="grid gap-3 lg:grid-cols-2">
            <TopList title="Top customers by visits" items={data.topVisits} />
            <TopList title="Top customers by spend" items={data.topSpend} />
          </div>
        </div>
      ) : null}
    </div>
  );
}
