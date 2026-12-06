"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import type { Card, CardDetail, CardEvent, Customer } from "@onusclub/shared";

/**
 * Everything about one customer, in a panel from the right of the Customers
 * page (the owner asked for this instead of a separate page): their card with
 * Add stamp and Redeem, a few numbers, Send card, and their history.
 *
 * Stamp, redeem and add-points use the same calls as the scanner and return
 * the updated card with its events, so the panel redraws from the response;
 * the list behind it is refreshed too.
 */

type Busy = "stamp" | "redeem" | "points" | null;

interface StampState {
  stamps_current?: number;
  points_current?: number;
  total_lifetime?: number;
  rewards_redeemed?: number;
}

function euro(cents: number): string {
  return new Intl.NumberFormat("nl-NL", { style: "currency", currency: "EUR" }).format(cents / 100);
}

function dayLabel(iso: string): string {
  const d = new Date(iso);
  const today = new Date();
  const y = new Date();
  y.setDate(today.getDate() - 1);
  if (d.toDateString() === today.toDateString()) return "Today";
  if (d.toDateString() === y.toDateString()) return "Yesterday";
  return d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: d.getFullYear() === today.getFullYear() ? undefined : "numeric" });
}

function describe(e: CardEvent): { icon: string; text: string } {
  const d = (e.deltaJson ?? {}) as Record<string, unknown>;
  switch (e.eventType) {
    case "stamp":
      return { icon: "☕", text: "Stamp" };
    case "redeem":
      return { icon: "🎁", text: "Reward redeemed" };
    case "points_add": {
      const pts = typeof d.points === "number" ? d.points : typeof d.points_added === "number" ? d.points_added : null;
      return { icon: "＋", text: pts !== null ? `${pts} points` : "Points added" };
    }
    case "signup":
      return { icon: "✦", text: "Joined" };
    case "expire":
      return { icon: "⌛", text: "Card expired" };
    case "manual_adjust":
      return { icon: "✎", text: "Adjusted by OnUsClub" };
    case "reset":
      return { icon: "↺", text: "Card reset" };
    default:
      return { icon: "•", text: e.eventType.replace(/_/g, " ") };
  }
}

export function CustomerPanel({
  customer,
  card,
  onSendCard,
  onRemove,
  onBlock,
  onClose,
}: {
  customer: Customer;
  card: Card | null;
  onSendCard: () => void;
  onRemove: () => void;
  onBlock: () => void;
  onClose: () => void;
}): JSX.Element {
  const router = useRouter();
  const [detail, setDetail] = useState<CardDetail | null>(null);
  const [loading, setLoading] = useState(Boolean(card));
  const [busy, setBusy] = useState<Busy>(null);
  const [error, setError] = useState<string | null>(null);
  const [flash, setFlash] = useState<string | null>(null);
  const [showAmount, setShowAmount] = useState(false);
  const [amount, setAmount] = useState("");
  const [menu, setMenu] = useState(false);

  useEffect(() => {
    if (!card) return;
    let live = true;
    setLoading(true);
    fetch(`/api/cards/${card.id}`)
      .then((r) => (r.ok ? (r.json() as Promise<CardDetail>) : null))
      .then((d) => {
        if (live) setDetail(d);
      })
      .catch(() => undefined)
      .finally(() => {
        if (live) setLoading(false);
      });
    return () => {
      live = false;
    };
  }, [card]);

  const c = detail?.card ?? card;
  const events = detail?.events ?? [];
  const s = ((c?.cardState ?? {}) as StampState);
  const isPoints = c?.programType === "points";
  const current = isPoints ? s.points_current ?? 0 : s.stamps_current ?? 0;
  const target = isPoints ? c?.pointsForReward ?? 0 : c?.stampsRequired ?? 0;
  const full = target > 0 && current >= target;
  const left = Math.max(0, target - current);
  const spent = events.reduce((n, e) => n + (e.amountCents ?? 0), 0);
  const lastVisit = events.find((e) => e.eventType === "stamp" || e.eventType === "points_add")?.createdAt ?? null;
  const stampedToday = events.some(
    (e) => e.eventType === "stamp" && new Date(e.createdAt).toDateString() === new Date().toDateString()
  );
  const blocked = c?.status === "blocked";
  const expired = c?.status === "expired";
  const inactive = blocked || expired;

  async function act(kind: "stamp" | "redeem" | "points"): Promise<void> {
    if (!c) return;
    const num = Number(amount.replace(",", "."));
    if (kind === "points" && !(num > 0)) {
      setError("Enter the bill amount in euros.");
      return;
    }
    // Scans are limited to one stamp a day; stamping by hand is not (two
    // coffees in one visit is fair), but a second tap is usually a mistake,
    // so it asks first.
    if (kind === "stamp" && stampedToday) {
      const ok = window.confirm(
        `${customer.name ?? "This customer"} already got a stamp today.\n\nAdd another one?`
      );
      if (!ok) return;
    }
    setBusy(kind);
    setError(null);
    const path = kind === "points" ? "add-points" : kind;
    const body = num > 0 ? { amount: num } : {};
    const res = await fetch(`/api/cards/${c.id}/${path}`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });
    const json = (await res.json().catch(() => ({}))) as CardDetail & { error?: string };
    setBusy(null);
    if (!res.ok) {
      // The api's reasons are short and already plain ("already stamped
      // today", "not enough stamps"); capitalise and pass them on.
      const msg = json.error ?? "That didn’t work. Please try again.";
      setError(msg.charAt(0).toUpperCase() + msg.slice(1) + (msg.endsWith(".") ? "" : "."));
      return;
    }
    setDetail({ card: json.card, events: json.events });
    setAmount("");
    setShowAmount(false);
    setFlash(kind === "redeem" ? "Reward redeemed 🎉" : kind === "points" ? "Points added ✓" : "Stamp added ✓");
    setTimeout(() => setFlash(null), 2200);
    router.refresh();
  }

  const name = customer.name ?? "Unnamed customer";
  const initials = name
    .split(/\s+/)
    .map((w) => w[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();

  // Events grouped by day, newest first (the api returns newest first).
  const groups: { day: string; items: CardEvent[] }[] = [];
  for (const e of events) {
    const day = dayLabel(e.createdAt);
    const g = groups[groups.length - 1];
    if (g && g.day === day) g.items.push(e);
    else groups.push({ day, items: [e] });
  }

  return (
    <div className="flex min-h-full flex-col">
      {/* Header */}
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <span className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-brand-green text-[15px] font-bold text-brand-cream">
            {initials}
          </span>
          <div className="min-w-0">
            <h2 className="truncate text-[20px] font-extrabold tracking-tight text-brand-green">{name}</h2>
            <p className="truncate text-[12.5px] text-brand-olive">
              {[customer.email, customer.phone].filter(Boolean).join(" · ") || "No contact details"}
            </p>
            <p className="text-[12px] text-brand-olive/70">
              Customer since{" "}
              {new Date(customer.createdAt).toLocaleDateString("en-GB", { month: "short", year: "numeric" })}
            </p>
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-1">
          <div className="relative">
            <button
              type="button"
              aria-label="More"
              aria-haspopup="menu"
              aria-expanded={menu}
              onClick={() => setMenu((m) => !m)}
              className="grid h-9 w-9 place-items-center rounded-full text-brand-olive hover:bg-brand-cream"
            >
              <svg viewBox="0 0 20 20" className="h-4 w-4" fill="currentColor" aria-hidden>
                <circle cx="4" cy="10" r="1.6" />
                <circle cx="10" cy="10" r="1.6" />
                <circle cx="16" cy="10" r="1.6" />
              </svg>
            </button>
            {menu ? (
              <div role="menu" className="absolute right-0 top-[calc(100%+4px)] z-10 w-40 rounded-2xl bg-white p-1.5 shadow-xl ring-1 ring-brand-green/10">
                <button type="button" role="menuitem" onClick={() => { setMenu(false); onRemove(); }} className="block w-full rounded-xl px-3 py-2 text-left text-[13px] text-brand-green hover:bg-brand-cream/60">
                  Remove
                </button>
                <button type="button" role="menuitem" onClick={() => { setMenu(false); onBlock(); }} className="block w-full rounded-xl px-3 py-2 text-left text-[13px] text-red-700 hover:bg-red-50">
                  Block
                </button>
              </div>
            ) : null}
          </div>
          <button type="button" onClick={onClose} aria-label="Close" className="grid h-9 w-9 place-items-center rounded-full text-brand-olive hover:bg-brand-cream">
            ✕
          </button>
        </div>
      </div>

      {!c ? (
        <div className="mt-6 rounded-[22px] bg-brand-cream/60 p-5">
          <p className="text-[14px] font-semibold text-brand-green">No card yet</p>
          <p className="mt-1 text-[13px] text-brand-olive">Give them a card so they can start collecting.</p>
          <button type="button" onClick={onSendCard} className="mt-4 inline-flex h-11 items-center rounded-full bg-brand-green px-5 text-[14px] font-semibold text-brand-cream hover:bg-brand-green-deep">
            Give them a card
          </button>
        </div>
      ) : (
        <>
          {/* The card, with the two counter actions */}
          <div className="relative mt-6 overflow-hidden rounded-[24px] bg-brand-green p-5 text-brand-cream">
            <span aria-hidden className="pointer-events-none absolute -right-16 -top-20 h-56 w-56 rounded-full bg-[radial-gradient(circle,rgba(176,137,79,0.35),transparent_65%)]" />
            <div className="relative flex items-baseline justify-between gap-3">
              <p className="truncate text-[13px] font-semibold text-brand-cream/80">{c.programName}</p>
              {blocked ? (
                <span className="rounded-full bg-red-500/20 px-2.5 py-0.5 text-[11px] font-semibold text-red-200">Blocked</span>
              ) : expired ? (
                <span className="rounded-full bg-brand-cream/15 px-2.5 py-0.5 text-[11px] font-semibold">Expired</span>
              ) : null}
            </div>

            {!isPoints && target > 0 && target <= 12 ? (
              <div className="relative mt-4 flex flex-wrap gap-1.5 sm:gap-2" aria-label={`${current} of ${target} stamps`}>
                {Array.from({ length: target }, (_, i) => (
                  <span
                    key={`${i}-${current}`}
                    className={`grid h-[30px] w-[30px] place-items-center rounded-full text-[13px] sm:h-9 sm:w-9 sm:text-[15px] ${
                      i < current ? "bg-brand-gold text-brand-green" : "bg-brand-cream/10 text-brand-cream/30"
                    } ${i === current - 1 && flash ? "ov-pop" : ""}`}
                  >
                    {i < current ? "✓" : ""}
                  </span>
                ))}
              </div>
            ) : (
              <div className="relative mt-4 h-2.5 overflow-hidden rounded-full bg-brand-cream/10">
                <span className="block h-full rounded-full bg-brand-gold transition-all" style={{ width: `${target > 0 ? Math.min(100, (current / target) * 100) : 0}%` }} />
              </div>
            )}

            <p className="relative mt-4 text-[26px] font-extrabold leading-none tracking-tight">
              {current} <span className="text-[16px] font-semibold text-brand-cream/60">of {target}{isPoints ? " points" : ""}</span>
            </p>
            <p className="relative mt-1.5 text-[13px] text-brand-cream/75">
              {full ? (
                <span className="font-semibold text-brand-gold">Card full: ready for a {c.rewardText}</span>
              ) : (
                <>
                  {left} more {isPoints ? "points" : left === 1 ? "stamp" : "stamps"} for a {c.rewardText}
                </>
              )}
            </p>

            {!inactive ? (
              <div className="relative mt-5 space-y-3">
                {isPoints || showAmount ? (
                  <label className="block">
                    <span className="text-[12px] text-brand-cream/70">{isPoints ? "Bill amount (€)" : "Sale amount (€), optional"}</span>
                    <input
                      inputMode="decimal"
                      value={amount}
                      onChange={(e) => setAmount(e.target.value)}
                      placeholder="0,00"
                      className="mt-1 block h-11 w-full rounded-xl bg-white px-3 text-[15px] text-brand-green placeholder:text-brand-olive/50 focus:outline-none focus:ring-2 focus:ring-brand-gold"
                    />
                  </label>
                ) : null}
                <div className="flex flex-wrap gap-2">
                  {full ? (
                    <button type="button" disabled={busy !== null} onClick={() => void act("redeem")} className="inline-flex h-12 flex-1 items-center justify-center rounded-full bg-brand-gold px-5 text-[15px] font-bold text-brand-green hover:bg-[#c09a5f] disabled:opacity-60">
                      {busy === "redeem" ? "Redeeming…" : "🎁 Redeem reward"}
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={busy !== null}
                      onClick={() => void act(isPoints ? "points" : "stamp")}
                      className="inline-flex h-12 flex-1 items-center justify-center rounded-full bg-brand-gold px-5 text-[15px] font-bold text-brand-green hover:bg-[#c09a5f] disabled:opacity-60"
                    >
                      {busy ? "Saving…" : isPoints ? "+ Add points" : "+ Add stamp"}
                    </button>
                  )}
                </div>
                {!isPoints && !full && stampedToday ? (
                  <p className="text-[12px] text-brand-cream/60">Already stamped today.</p>
                ) : null}
                {!isPoints && !showAmount ? (
                  <button type="button" onClick={() => setShowAmount(true)} className="text-[12.5px] font-semibold text-brand-cream/70 underline-offset-4 hover:text-brand-cream hover:underline">
                    + Add the sale amount
                  </button>
                ) : null}
              </div>
            ) : null}

            {flash ? (
              <p role="status" className="ov-pop relative mt-4 inline-flex rounded-full bg-brand-cream px-3 py-1.5 text-[13px] font-bold text-brand-green">
                {flash}
              </p>
            ) : null}
          </div>

          {error ? (
            <p role="alert" className="mt-3 rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-[13px] text-red-800">
              {error}
            </p>
          ) : null}

          {/* Numbers */}
          <div className="mt-4 grid grid-cols-4 gap-2 text-center">
            {[
              { k: "Visits", v: String(s.total_lifetime ?? 0) },
              { k: "Rewards", v: String(s.rewards_redeemed ?? 0) },
              { k: "Spent", v: spent > 0 ? euro(spent).replace(/,00$/, "") : "—" },
              { k: "Last in", v: lastVisit ? dayLabel(lastVisit) : "Never" },
            ].map((x) => (
              <div key={x.k} className="rounded-2xl bg-brand-cream/60 px-2 py-3">
                <p className="truncate text-[15px] font-extrabold text-brand-green">{loading ? "·" : x.v}</p>
                <p className="text-[11px] text-brand-olive">{x.k}</p>
              </div>
            ))}
          </div>

          {/* Their phone */}
          <button
            type="button"
            onClick={onSendCard}
            className="mt-4 flex w-full items-center justify-between rounded-2xl px-4 py-3.5 text-left ring-1 ring-brand-green/10 hover:ring-brand-green/30"
          >
            <span>
              <span className="block text-[14px] font-semibold text-brand-green">Send card</span>
              <span className="block text-[12px] text-brand-olive">Show their QR, or email it to them</span>
            </span>
            <span aria-hidden className="text-[18px] text-brand-olive">›</span>
          </button>

          {/* History */}
          <h3 className="mt-6 text-[14px] font-bold text-brand-green">History</h3>
          {loading ? (
            <p className="mt-2 text-[13px] text-brand-olive">Loading…</p>
          ) : groups.length === 0 ? (
            <p className="mt-2 text-[13px] text-brand-olive">Nothing yet.</p>
          ) : (
            <div className="mt-2 space-y-3 pb-4">
              {groups.map((g) => (
                <div key={g.day}>
                  <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-brand-olive/70">{g.day}</p>
                  <ul className="mt-1">
                    {g.items.map((e) => {
                      const { icon, text } = describe(e);
                      return (
                        <li key={e.id} className="flex items-center justify-between gap-3 border-b border-brand-green/5 py-2 text-[13px] last:border-0">
                          <span className="flex items-center gap-2.5 text-brand-green">
                            <span aria-hidden className="grid h-7 w-7 place-items-center rounded-full bg-brand-cream text-[13px]">{icon}</span>
                            {text}
                          </span>
                          <span className="tabular-nums text-brand-olive">
                            {e.amountCents !== null && e.amountCents !== undefined ? euro(e.amountCents) : ""}
                            <span className="ml-2 text-brand-olive/60">
                              {new Date(e.createdAt).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })}
                            </span>
                          </span>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}
