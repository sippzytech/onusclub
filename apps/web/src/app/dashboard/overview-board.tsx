"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";

/**
 * The Overview, drawn exactly like the dashboard on onusclub.com
 * (components/site/DashboardShowcase.tsx in the website repo): four stat
 * tiles, visits trend, busiest hours, new vs returning, customer groups and a
 * live activity feed, with the same entrance animations. Here every figure is
 * the café's own; the page (server) does the fetching and passes plain data.
 *
 * No animation library in this app, so the motion is CSS (globals.css,
 * `ov-*`) plus one requestAnimationFrame count-up. All of it is skipped under
 * prefers-reduced-motion.
 */

export interface OverviewStat {
  label: string;
  value: number;
  /** Shown before the number, e.g. "€". */
  prefix?: string;
  /** Format as money (value is in cents). */
  money?: boolean;
  note: string;
}

export interface OverviewFeedItem {
  id: number;
  cardId: string;
  who: string;
  what: string;
  /** Sale amount, or a relative time when there is none. */
  right: string;
}

export interface OverviewData {
  rangeLabel: string;
  stats: OverviewStat[];
  trend: number[];
  /** e.g. "+18%", or null when there is nothing to compare. */
  trendChange: string | null;
  hours: { h: string; v: number }[];
  peakLabel: string | null;
  /** 0..1 share of visits by returning customers, or null with no visits. */
  returningShare: number | null;
  segments: { label: string; n: number; cls: string }[];
  atRisk: number;
  feed: OverviewFeedItem[];
  currency: string;
}

function useReducedMotion(): boolean {
  const [reduce, setReduce] = useState(false);
  useEffect(() => {
    const m = window.matchMedia("(prefers-reduced-motion: reduce)");
    setReduce(m.matches);
    const on = (e: MediaQueryListEvent): void => setReduce(e.matches);
    m.addEventListener("change", on);
    return () => m.removeEventListener("change", on);
  }, []);
  return reduce;
}

function CountUp({ to, format }: { to: number; format: (n: number) => string }): JSX.Element {
  const reduce = useReducedMotion();
  const [v, setV] = useState(0);
  useEffect(() => {
    if (reduce) return;
    let raf = 0;
    const start = performance.now();
    const tick = (now: number): void => {
      const t = Math.min(1, (now - start) / 1600);
      // easeOutQuint, close to the website's [0.22, 1, 0.36, 1].
      setV(to * (1 - Math.pow(1 - t, 5)));
      if (t < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [to, reduce]);
  return <>{format(reduce ? to : Math.round(v))}</>;
}

function Trend({ data }: { data: number[] }): JSX.Element {
  const max = Math.max(1, ...data);
  const n = Math.max(2, data.length);
  const pts = (data.length > 1 ? data : [0, 0]).map(
    (v, i) => [(i / (n - 1)) * 300, 100 - (v / max) * 86] as const
  );
  const line = pts.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)} ${y.toFixed(1)}`).join(" ");
  return (
    <svg viewBox="0 0 300 104" className="h-32 w-full" preserveAspectRatio="none" aria-hidden>
      <defs>
        <linearGradient id="ovTrendFill" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor="#B0894F" stopOpacity="0.35" />
          <stop offset="1" stopColor="#B0894F" stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={`${line} L300 104 L0 104Z`} fill="url(#ovTrendFill)" className="ov-fade" style={{ animationDelay: "0.8s" }} />
      <path
        d={line}
        fill="none"
        stroke="#B0894F"
        // No vectorEffect: with non-scaling-stroke, Chrome measures the dash
        // in screen pixels and the drawn line stopped short of the end.
        strokeWidth="1.8"
        strokeLinejoin="round"
        strokeLinecap="round"
        pathLength={1}
        className="ov-draw"
      />
    </svg>
  );
}

function money(cents: number, currency: string): string {
  // Same style as centsToEuroString elsewhere in the dashboard ("€ 448").
  return new Intl.NumberFormat("nl-NL", {
    style: "currency",
    currency,
    maximumFractionDigits: 0,
  }).format(cents / 100);
}

export function OverviewBoard({ data }: { data: OverviewData }): JSX.Element {
  const router = useRouter();
  const hmax = Math.max(1, ...data.hours.map((h) => h.v));

  // "Live": re-read the page every 30 seconds so new scans land in the feed
  // and the numbers without a reload. Paused while the tab is hidden.
  useEffect(() => {
    const id = window.setInterval(() => {
      if (document.visibilityState === "visible") router.refresh();
    }, 30_000);
    return () => window.clearInterval(id);
  }, [router]);

  const returningPct = data.returningShare === null ? null : Math.round(data.returningShare * 100);

  return (
    <div className="grid gap-4">
      {/* Stat tiles */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {data.stats.map((s, i) => (
          <div
            key={s.label}
            className="ov-rise rounded-2xl bg-white p-4 ring-1 ring-brand-green/10"
            style={{ animationDelay: `${0.08 * i}s` }}
          >
            <div className="text-[12px] font-semibold text-brand-olive">{s.label}</div>
            <div className="mt-1 text-[26px] font-extrabold tabular-nums tracking-tight text-brand-green sm:text-[30px]">
              <CountUp
                to={s.value}
                format={(n) => (s.money ? money(n, data.currency) : n.toLocaleString("en-US"))}
              />
            </div>
            <div className="text-[12px] text-[#2f6b4c]">{s.note}</div>
          </div>
        ))}
      </div>

      <div className="grid gap-3 lg:grid-cols-[1.4fr_1fr]">
        {/* Visits trend */}
        <div className="rounded-2xl bg-white p-4 ring-1 ring-brand-green/10">
          <div className="flex items-baseline justify-between gap-3">
            <div className="text-[14px] font-bold text-brand-green">Visits</div>
            <div className="text-[12px] text-brand-olive">
              {data.rangeLabel}
              {data.trendChange ? (
                <>
                  {" · "}
                  <span
                    className="font-semibold text-[#2f6b4c]"
                    title="The second half of this period compared with the first half"
                  >
                    {data.trendChange}
                  </span>
                </>
              ) : null}
            </div>
          </div>
          <div className="mt-3">
            <Trend data={data.trend} />
          </div>
          {data.trend.every((v) => v === 0) ? (
            <p className="mt-1 text-[12px] text-brand-olive">No visits in this period yet. Each scan adds one.</p>
          ) : null}
        </div>

        {/* Busiest hours */}
        <div className="rounded-2xl bg-white p-4 ring-1 ring-brand-green/10">
          <div className="flex items-baseline justify-between gap-3">
            <div className="text-[14px] font-bold text-brand-green">Busiest hours</div>
            <div className="text-[12px] text-brand-olive">{data.peakLabel ? `peak ${data.peakLabel}` : "no visits yet"}</div>
          </div>
          <div className="mt-3 flex h-32 items-end gap-1.5">
            {data.hours.map((h, i) => (
              <div key={h.h} className="flex flex-1 flex-col items-center gap-1">
                <div
                  className={`ov-grow w-full origin-bottom rounded-t-md ${
                    h.v === hmax && h.v > 0 ? "bg-brand-gold" : "bg-brand-green/80"
                  }`}
                  style={{
                    height: `${Math.max(h.v > 0 ? 4 : 2, (h.v / hmax) * 100)}px`,
                    animationDelay: `${0.3 + i * 0.05}s`,
                  }}
                  title={`${h.h}:00 · ${h.v} visit${h.v === 1 ? "" : "s"}`}
                />
                <span className="text-[10px] tabular-nums text-brand-olive">{h.h}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="grid gap-3 lg:grid-cols-3">
        {/* New vs returning */}
        <div className="flex items-center gap-4 rounded-2xl bg-white p-4 ring-1 ring-brand-green/10">
          <svg viewBox="0 0 36 36" className="h-20 w-20 shrink-0 -rotate-90" aria-hidden>
            <circle cx="18" cy="18" r="15.9" fill="none" stroke="#e6ebdf" strokeWidth="5" />
            {returningPct !== null && returningPct > 0 ? (
              <circle
                cx="18"
                cy="18"
                r="15.9"
                fill="none"
                stroke="#14271C"
                strokeWidth="5"
                strokeLinecap="round"
                pathLength={1}
                className="ov-ring"
                style={{ ["--ov-ring" as string]: String(returningPct / 100) }}
              />
            ) : null}
          </svg>
          <div>
            <div className="text-[14px] font-bold text-brand-green">New vs returning</div>
            {returningPct === null ? (
              <div className="mt-1 text-[13px] text-brand-olive">Shows once customers start visiting.</div>
            ) : (
              <>
                <div className="mt-1 text-[13px] text-brand-olive">
                  <span className="font-bold text-brand-green">{returningPct}%</span> are regulars
                </div>
                <div className="text-[13px] text-brand-olive">
                  <span className="font-bold text-brand-green">{100 - returningPct}%</span> first-timers
                </div>
              </>
            )}
          </div>
        </div>

        {/* Segments */}
        <div className="rounded-2xl bg-white p-4 ring-1 ring-brand-green/10">
          <div className="text-[14px] font-bold text-brand-green">Customer groups</div>
          <div className="mt-3 flex flex-wrap gap-2">
            {data.segments.map((g, i) => (
              <span
                key={g.label}
                className={`ov-pop rounded-full px-3 py-1.5 text-[12px] font-semibold ${g.cls}`}
                style={{ animationDelay: `${0.5 + i * 0.08}s` }}
              >
                {g.label} · {g.n}
              </span>
            ))}
          </div>
          <div className="mt-3 text-[12px] text-brand-olive">
            {data.atRisk > 0 ? (
              <>
                {data.atRisk} regular{data.atRisk === 1 ? " hasn’t" : "s haven’t"} been in for a while.{" "}
                <Link href="/dashboard/messages" className="font-semibold text-brand-green underline-offset-2 hover:underline">
                  Send them a nudge
                </Link>
                .
              </>
            ) : (
              "Groups fill in as customers visit. You can send each group its own message."
            )}
          </div>
        </div>

        {/* Live activity */}
        <div className="rounded-2xl bg-white p-4 ring-1 ring-brand-green/10">
          <div className="flex items-center justify-between">
            <div className="text-[14px] font-bold text-brand-green">Activity</div>
            <span className="flex items-center gap-1.5 text-[11px] font-semibold text-[#2f6b4c]">
              <span className="ov-blink h-1.5 w-1.5 rounded-full bg-[#2f6b4c]" />
              Live
            </span>
          </div>
          {data.feed.length === 0 ? (
            <p className="mt-3 text-[12.5px] text-brand-olive">No activity yet. Scans and new customers show up here.</p>
          ) : (
            <ul className="mt-2">
              {data.feed.map((f, k) => (
                <li
                  key={f.id}
                  className="ov-rise flex items-center justify-between gap-3 border-b border-brand-green/5 py-[7px] text-[12.5px] last:border-0"
                  style={{ animationDelay: `${0.4 + k * 0.06}s` }}
                >
                  <Link href={`/dashboard/cards/${f.cardId}`} className="min-w-0 truncate hover:underline underline-offset-2">
                    <span className="font-semibold text-brand-green">{f.who}</span>{" "}
                    <span className="text-brand-olive">{f.what}</span>
                  </Link>
                  <span className="shrink-0 tabular-nums text-brand-olive">{f.right}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}

