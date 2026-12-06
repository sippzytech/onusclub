"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import type { Card, Customer } from "@onusclub/shared";
import { AddCustomerForm } from "./add-customer-form";
import { CustomerImportExport } from "./import-export";
import { SendCardPanel } from "./send-card-panel";
import { CustomerPanel } from "./customer-panel";

/**
 * The Customers page, rebuilt to be read at a glance.
 *
 * The old one listed every customer at once (6,800 px tall at 100 people),
 * showed join month, phone and birthday, and put red Remove and Block buttons
 * on every row, with a permanent add form and the import panel below. What an
 * owner actually wants to know about a customer is how far along their card
 * is and when they were last in, so that is what each row shows. Filters
 * answer the usual questions in one tap, risky actions live in a small menu,
 * and adding or importing opens only when asked for.
 *
 * Every filter is derived from the customers and cards the page already
 * loads; there is no new endpoint and nothing stored.
 */

const PAGE = 25;
const DAY = 86_400_000;

type FilterId = "all" | "regulars" | "new" | "away" | "birthdays";

interface Row {
  customer: Customer;
  cards: Card[];
  /** The card shown in the row: the most recently used one. */
  card: Card | null;
  visits: number;
  lastVisit: number | null;
  birthdayThisMonth: boolean;
}

function avatarColorFor(name: string): string {
  const palette = ["bg-brand-green", "bg-brand-olive", "bg-[#3d2a1f]", "bg-[#3a4d3f]", "bg-[#5b4332]", "bg-[#2f3a4d]"];
  let hash = 0;
  for (let i = 0; i < name.length; i++) hash = (hash * 31 + name.charCodeAt(i)) & 0xff;
  return palette[hash % palette.length];
}

function initialsFor(name: string | null): string {
  if (!name) return "?";
  return name
    .split(/\s+/)
    .map((s) => s[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();
}

function ago(ts: number | null): string {
  if (ts === null) return "Never";
  // Calendar days in the viewer's timezone, not 24-hour blocks: a stamp at
  // 23:00 yesterday is "Yesterday" at 08:00 today, not "Today".
  const startOf = (t: number): number => {
    const d = new Date(t);
    d.setHours(0, 0, 0, 0);
    return d.getTime();
  };
  const days = Math.round((startOf(Date.now()) - startOf(ts)) / DAY);
  if (days <= 0) return "Today";
  if (days === 1) return "Yesterday";
  if (days < 7) return `${days} days ago`;
  if (days < 30) {
    const w = Math.floor(days / 7);
    return `${w} week${w === 1 ? "" : "s"} ago`;
  }
  const m = Math.floor(days / 30);
  return m < 12 ? `${m} month${m === 1 ? "" : "s"} ago` : "Over a year ago";
}

function stateOf(card: Card): { current: number; lifetime: number } {
  const s = (card.cardState ?? {}) as {
    stamps_current?: number;
    points_current?: number;
    total_lifetime?: number;
  };
  return {
    current: card.programType === "points" ? s.points_current ?? 0 : s.stamps_current ?? 0,
    lifetime: s.total_lifetime ?? 0,
  };
}

/** The card's progress: dots for a stamp card, a bar for points. */
function Progress({ card }: { card: Card | null }): JSX.Element {
  if (!card) return <span className="text-[12.5px] text-brand-olive/70">No card yet</span>;
  const { current } = stateOf(card);
  if (card.programType === "stamp" && card.stampsRequired > 0 && card.stampsRequired <= 12) {
    return (
      <span className="flex items-center gap-2.5">
        <span className="flex gap-[3px]" aria-hidden>
          {Array.from({ length: card.stampsRequired }, (_, i) => (
            <span
              key={i}
              className={`h-2.5 w-2.5 rounded-full ${i < current ? "bg-brand-gold" : "bg-brand-green/10"}`}
            />
          ))}
        </span>
        <span className="text-[12.5px] tabular-nums text-brand-olive">
          {current}/{card.stampsRequired}
        </span>
      </span>
    );
  }
  const target = card.programType === "points" ? card.pointsForReward ?? 0 : card.stampsRequired;
  const pct = target > 0 ? Math.min(100, (current / target) * 100) : 0;
  return (
    <span className="flex items-center gap-2.5">
      <span className="h-2 w-24 overflow-hidden rounded-full bg-brand-green/10" aria-hidden>
        <span className="block h-full rounded-full bg-brand-gold" style={{ width: `${pct}%` }} />
      </span>
      <span className="text-[12.5px] tabular-nums text-brand-olive">
        {current}/{target}
        {card.programType === "points" ? " pts" : ""}
      </span>
    </span>
  );
}

export function CustomersBoard({ customers, cards, programs, openCustomerId }: {
  customers: Customer[];
  cards: Card[];
  programs: Array<{ id: string; name: string }>;
  /** Open this customer's panel straight away (?open=, from the Overview's top customers). */
  openCustomerId?: string;
}): JSX.Element {
  const router = useRouter();
  const [filter, setFilter] = useState<FilterId>("all");
  const [query, setQuery] = useState("");
  const [shown, setShown] = useState(PAGE);
  const [menuFor, setMenuFor] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [panel, setPanel] = useState<"add" | "import" | "customer" | null>(
    openCustomerId && customers.some((c) => c.id === openCustomerId) ? "customer" : null
  );
  // The customer whose panel is open (tapping a row), by id, so it follows the
  // list when it refreshes after a stamp.
  const [openId, setOpenId] = useState<string | null>(
    openCustomerId && customers.some((c) => c.id === openCustomerId) ? openCustomerId : null
  );
  // The "give them their card" panel, after adding someone or from a row.
  const [cardFor, setCardFor] = useState<{
    cardId: string;
    qrToken: string;
    name: string;
    email: string | null;
    justAdded: boolean;
  } | null>(null);
  const [cardError, setCardError] = useState<string | null>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  const rows: Row[] = useMemo(() => {
    const byCustomer = new Map<string, Card[]>();
    for (const c of cards) {
      const list = byCustomer.get(c.customerId) ?? [];
      list.push(c);
      byCustomer.set(c.customerId, list);
    }
    const month = new Date().getMonth() + 1;
    return customers
      .map((customer) => {
        const own = (byCustomer.get(customer.id) ?? []).sort(
          (a, b) => (b.lastEventAt ? Date.parse(b.lastEventAt) : 0) - (a.lastEventAt ? Date.parse(a.lastEventAt) : 0)
        );
        const visits = own.reduce((n, c) => n + stateOf(c).lifetime, 0);
        const last = own.reduce<number | null>((m, c) => {
          if (!c.lastEventAt || stateOf(c).lifetime === 0) return m;
          const t = Date.parse(c.lastEventAt);
          return m === null || t > m ? t : m;
        }, null);
        const bm = customer.birthday ? Number(customer.birthday.slice(5, 7)) : null;
        return { customer, cards: own, card: own[0] ?? null, visits, lastVisit: last, birthdayThisMonth: bm === month };
      })
      .sort(
        (a, b) =>
          (b.lastVisit ?? -1) - (a.lastVisit ?? -1) ||
          Date.parse(b.customer.createdAt) - Date.parse(a.customer.createdAt)
      );
  }, [customers, cards]);

  const now = Date.now();
  const tests: Record<FilterId, (r: Row) => boolean> = {
    all: () => true,
    // Came in at least five times, and recently.
    regulars: (r) => r.visits >= 5 && r.lastVisit !== null && now - r.lastVisit <= 30 * DAY,
    new: (r) => now - Date.parse(r.customer.createdAt) <= 30 * DAY,
    // Has been in, but not for a month: the ones worth a nudge.
    away: (r) => r.lastVisit !== null && now - r.lastVisit > 30 * DAY,
    birthdays: (r) => r.birthdayThisMonth,
  };
  const FILTERS: { id: FilterId; label: string }[] = [
    { id: "all", label: "All" },
    { id: "regulars", label: "Regulars" },
    { id: "new", label: "New this month" },
    { id: "away", label: "Haven’t been back" },
    { id: "birthdays", label: "Birthdays this month" },
  ];

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return rows.filter(
      (r) =>
        tests[filter](r) &&
        (!q ||
          [r.customer.name, r.customer.phone, r.customer.email]
            .filter(Boolean)
            .some((s) => String(s).toLowerCase().includes(q)))
    );
    // tests depends only on `now` and the filter id.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rows, filter, query]);

  useEffect(() => setShown(PAGE), [filter, query]);

  useEffect(() => {
    if (!menuFor) return;
    const onDown = (e: MouseEvent): void => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) setMenuFor(null);
    };
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === "Escape") setMenuFor(null);
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [menuFor]);

  /**
   * Show a customer their card's QR. A customer without a card (added by
   * hand before this existed, or imported with "Don't create cards") gets
   * one on the café's offer first. The email is not sent automatically: the
   * panel offers it.
   */
  async function openCard(customer: Customer, card: Card | null, justAdded: boolean): Promise<void> {
    setMenuFor(null);
    setCardError(null);
    setPanel("add");
    if (card) {
      setCardFor({ cardId: card.id, qrToken: card.qrToken, name: customer.name ?? "Customer", email: customer.email, justAdded });
      return;
    }
    const programId = programs[0]?.id;
    if (!programId) {
      setCardError("Create an offer first, then you can give customers a card.");
      return;
    }
    const res = await fetch("/api/cards", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ customerId: customer.id, programId, sendInvite: false }),
    });
    const body = (await res.json().catch(() => ({}))) as { card?: Card; error?: string };
    if (!res.ok || !body.card) {
      setCardError("We couldn’t create a card for them. Please try again.");
      return;
    }
    router.refresh();
    setCardFor({ cardId: body.card.id, qrToken: body.card.qrToken, name: customer.name ?? "Customer", email: customer.email, justAdded });
  }

  function closePanel(): void {
    setPanel(null);
    setOpenId(null);
    setCardFor(null);
    setCardError(null);
  }

  useEffect(() => {
    if (!panel) return;
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === "Escape") closePanel();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [panel]);

  /**
   * Remove: deletes the customer and cascades their cards and history. They
   * can sign up again from zero, which is the difference from a block, and
   * the confirm says so, because the two are easy to muddle at a till.
   */
  async function remove(c: Customer): Promise<void> {
    setMenuFor(null);
    const name = c.name ?? "this customer";
    if (!window.confirm(`Remove ${name}?\n\nTheir card, stamps and history are deleted. They can sign up again from scratch.`)) return;
    setError(null);
    setBusyId(c.id);
    const res = await fetch(`/api/customers/${c.id}`, { method: "DELETE" });
    setBusyId(null);
    if (!res.ok) {
      const b = (await res.json().catch(() => ({}))) as { error?: string };
      setError(b.error ?? "We couldn’t remove this customer. Please try again.");
      return;
    }
    router.refresh();
  }

  /**
   * Block: stops them signing up again AND blocks the card they hold. The
   * reason is required by the API: a block nobody can review later is one
   * nobody can safely lift.
   */
  async function block(c: Customer): Promise<void> {
    setMenuFor(null);
    const name = c.name ?? "this customer";
    if (!c.email && !c.phone) {
      setError(`${name} has no email or phone, so there is nothing to block them by. Remove them instead.`);
      return;
    }
    const reason = window.prompt(
      `Block ${name}?\n\nTheir card stops working and they cannot sign up here again.\n\nWhy are you blocking them? (recorded, and shown if you lift it later)`
    );
    if (reason === null) return;
    if (reason.trim().length < 3) {
      setError("Please give a reason of at least a few words.");
      return;
    }
    setError(null);
    setBusyId(c.id);
    const res = await fetch(`/api/customers/${c.id}/block`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ reason: reason.trim() }),
    });
    setBusyId(null);
    if (!res.ok) {
      const b = (await res.json().catch(() => ({}))) as { error?: string };
      setError(b.error ?? "We couldn’t block this customer. Please try again.");
      return;
    }
    router.refresh();
  }

  const page = visible.slice(0, shown);
  const openRow = openId ? rows.find((r) => r.customer.id === openId) ?? null : null;

  return (
    <div className="space-y-4">
      {/* Filters, search and the two actions */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        {/* Scrolls sideways on a phone. The 2 px of padding is room for the
            chips' 1 px ring, which a scrolling box would otherwise clip; from
            sm up they wrap and nothing needs to scroll or clip at all. */}
        <div className="-mx-4 flex gap-2 overflow-x-auto px-4 py-0.5 [scrollbar-width:none] sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0.5 [&::-webkit-scrollbar]:hidden">
          {FILTERS.map((f) => {
            const n = rows.filter(tests[f.id]).length;
            const on = filter === f.id;
            return (
              <button
                key={f.id}
                type="button"
                aria-pressed={on}
                onClick={() => setFilter(f.id)}
                className={`shrink-0 whitespace-nowrap rounded-full px-3.5 py-2 text-[13px] font-semibold transition-colors ${
                  on ? "bg-brand-green text-brand-cream" : "bg-white text-brand-green ring-1 ring-brand-green/10 hover:ring-brand-gold"
                }`}
              >
                {f.label} <span className={on ? "text-brand-cream/60" : "text-brand-olive"}>{n}</span>
              </button>
            );
          })}
        </div>
        <div className="flex shrink-0 gap-2">
          <button
            type="button"
            onClick={() => setPanel("import")}
            className="inline-flex h-10 items-center rounded-full bg-white px-4 text-[13px] font-semibold text-brand-green ring-1 ring-brand-green/15 hover:ring-brand-green/40"
          >
            Import / Export
          </button>
          <button
            type="button"
            onClick={() => setPanel("add")}
            className="inline-flex h-10 items-center rounded-full bg-brand-green px-4 text-[13px] font-semibold text-brand-cream hover:bg-brand-green-deep"
          >
            + Add customer
          </button>
        </div>
      </div>

      <div className="relative">
        <svg viewBox="0 0 20 20" fill="none" className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-brand-olive" aria-hidden>
          <circle cx="9" cy="9" r="6" stroke="currentColor" strokeWidth="1.6" />
          <path d="M14 14l3 3" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
        </svg>
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search by name, phone or email"
          aria-label="Search customers"
          className="block h-12 w-full rounded-2xl bg-white pl-11 pr-4 text-[14px] text-brand-green ring-1 ring-brand-green/10 placeholder:text-brand-olive/70 focus:outline-none focus:ring-brand-green/30"
        />
      </div>

      {error ? (
        <div role="alert" className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-[13px] text-red-800">
          {error}
        </div>
      ) : null}

      {/* The list */}
      <div className="overflow-visible rounded-[22px] bg-white ring-1 ring-brand-green/10">
        {/* Same grid as the rows (and the same 40 px menu column beside it),
            so the headings sit exactly over their columns. */}
        <div className="hidden items-center border-b border-brand-green/10 text-[11px] font-semibold uppercase tracking-[0.12em] text-brand-olive sm:flex">
          <div className="grid flex-1 grid-cols-[minmax(0,1.6fr)_minmax(0,1.2fr)_minmax(0,0.8fr)] gap-x-4 py-3 pl-5">
            <span>Customer</span>
            <span>Card</span>
            <span>Last visit</span>
          </div>
          <span className="w-[40px] shrink-0" />
        </div>

        {customers.length === 0 ? (
          <div className="px-5 py-14 text-center">
            <p className="text-[15px] font-semibold text-brand-green">No customers yet</p>
            <p className="mt-1 text-[13px] text-brand-olive">
              Show your join QR from the Overview, or add someone by hand.
            </p>
          </div>
        ) : page.length === 0 ? (
          <p className="px-5 py-10 text-center text-[13px] text-brand-olive">Nobody here. Try another filter or search.</p>
        ) : (
          <ul>
            {page.map((r) => {
              const c = r.customer;
              const name = c.name ?? "Unnamed customer";
              const blocked = r.cards.some((k) => k.status === "blocked");
              const expired = !blocked && r.card?.status === "expired";
              const body = (
                <>
                  <span className="col-span-2 flex min-w-0 items-center gap-3 sm:col-span-1">
                    <span
                      className={`grid h-9 w-9 shrink-0 place-items-center rounded-full text-[12px] font-bold text-white ${avatarColorFor(name)}`}
                    >
                      {initialsFor(c.name)}
                    </span>
                    <span className="min-w-0">
                      <span className="flex items-center gap-2">
                        <span className="truncate text-[14px] font-semibold text-brand-green">{name}</span>
                        {r.birthdayThisMonth ? (
                          <span title="Birthday this month" aria-label="Birthday this month">🎂</span>
                        ) : null}
                        {blocked ? (
                          <span className="rounded-full bg-red-50 px-2 py-0.5 text-[11px] font-semibold text-red-700">Blocked</span>
                        ) : expired ? (
                          <span className="rounded-full bg-brand-green/5 px-2 py-0.5 text-[11px] font-semibold text-brand-olive">Expired</span>
                        ) : null}
                      </span>
                      <span className="block truncate text-[12px] text-brand-olive">{c.email ?? c.phone ?? "No contact details"}</span>
                    </span>
                  </span>
                  <span className="flex items-center gap-3 pl-12 sm:pl-0">
                    <Progress card={r.card} />
                  </span>
                  <span className="justify-self-end text-right text-[13px] text-brand-olive sm:justify-self-auto sm:text-left">
                    {ago(r.lastVisit)}
                    {r.visits > 0 ? (
                      <span className="text-brand-olive/60"> · {r.visits} visit{r.visits === 1 ? "" : "s"}</span>
                    ) : null}
                    {/* The row opens the customer's page (history, manual
                        stamp and redeem); the arrow says so. */}
                    <span aria-hidden className="ml-2 text-[16px] text-brand-olive/50">›</span>
                  </span>
                </>
              );
              const rowClass =
                "grid flex-1 grid-cols-[auto_1fr] items-center gap-x-4 gap-y-1.5 py-3.5 pl-5 sm:grid-cols-[minmax(0,1.6fr)_minmax(0,1.2fr)_minmax(0,0.8fr)] sm:items-center";
              return (
                <li
                  key={c.id}
                  className={`relative flex items-center border-b border-brand-green/5 last:border-0 ${busyId === c.id ? "opacity-50" : ""} ${
                    "hover:bg-brand-cream/40"
                  }`}
                >
                  {/* Opens the customer's side panel: card, Add stamp,
                      Redeem, Send card and history. */}
                  <button
                    type="button"
                    onClick={() => {
                      setMenuFor(null);
                      setOpenId(c.id);
                      setPanel("customer");
                    }}
                    className={`${rowClass} text-left`}
                  >
                    {body}
                  </button>
                  <div ref={menuFor === c.id ? menuRef : undefined} className="relative w-[40px] shrink-0 self-start pt-3.5 sm:self-center sm:pt-0">
                    <button
                      type="button"
                      aria-label={`More for ${name}`}
                      aria-haspopup="menu"
                      aria-expanded={menuFor === c.id}
                      onClick={() => setMenuFor((m) => (m === c.id ? null : c.id))}
                      className="grid h-8 w-8 place-items-center rounded-full text-brand-olive hover:bg-brand-green/5 hover:text-brand-green"
                    >
                      <svg viewBox="0 0 20 20" className="h-4 w-4" fill="currentColor" aria-hidden>
                        <circle cx="4" cy="10" r="1.6" />
                        <circle cx="10" cy="10" r="1.6" />
                        <circle cx="16" cy="10" r="1.6" />
                      </svg>
                    </button>
                    {menuFor === c.id ? (
                      <div
                        role="menu"
                        className="absolute right-2 top-[calc(100%+4px)] z-20 w-48 rounded-2xl bg-white p-1.5 shadow-xl ring-1 ring-brand-green/10"
                      >
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => void openCard(c, r.card, false)}
                          className="block w-full rounded-xl px-3 py-2 text-left text-[13px] font-semibold text-brand-green hover:bg-brand-cream/60"
                        >
                          Send card
                        </button>
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => void remove(c)}
                          className="block w-full rounded-xl px-3 py-2 text-left text-[13px] text-brand-green hover:bg-brand-cream/60"
                        >
                          Remove
                        </button>
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => void block(c)}
                          className="block w-full rounded-xl px-3 py-2 text-left text-[13px] text-red-700 hover:bg-red-50"
                        >
                          Block
                        </button>
                      </div>
                    ) : null}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      {visible.length > shown ? (
        <div className="flex flex-col items-center gap-1.5 pt-1">
          <button
            type="button"
            onClick={() => setShown((n) => n + PAGE)}
            className="inline-flex h-11 items-center rounded-full bg-white px-6 text-[13px] font-semibold text-brand-green ring-1 ring-brand-green/15 hover:ring-brand-green/40"
          >
            Show {Math.min(PAGE, visible.length - shown)} more
          </button>
          <span className="text-[12px] text-brand-olive">
            Showing {shown} of {visible.length}
          </span>
        </div>
      ) : null}

      {/* Add: a panel from the right. Import / Export: a centred window. */}
      {panel ? (
        <div
          className="fixed inset-0 z-50 bg-black/40"
          onClick={(e) => {
            if (e.target === e.currentTarget) closePanel();
          }}
        >
          {panel === "customer" && openRow ? (
            <div role="dialog" aria-modal="true" aria-label={openRow.customer.name ?? "Customer"} className="absolute inset-y-0 right-0 w-full max-w-md overflow-y-auto bg-white p-6 shadow-2xl">
              <CustomerPanel
                key={openRow.customer.id}
                customer={openRow.customer}
                card={openRow.card}
                onSendCard={() => void openCard(openRow.customer, openRow.card, false)}
                onRemove={() => {
                  void remove(openRow.customer).then(closePanel);
                }}
                onBlock={() => {
                  void block(openRow.customer);
                }}
                onClose={closePanel}
              />
            </div>
          ) : panel === "add" ? (
            <div role="dialog" aria-modal="true" aria-label={cardFor ? "Give them their card" : "Add a customer"} className="absolute inset-y-0 right-0 w-full max-w-md overflow-y-auto bg-white p-6 shadow-2xl">
              <div className="flex justify-end">
                <button type="button" onClick={closePanel} aria-label="Close" className="grid h-9 w-9 place-items-center rounded-full text-brand-olive hover:bg-brand-cream">
                  ✕
                </button>
              </div>
              {cardFor ? (
                <SendCardPanel
                  cardId={cardFor.cardId}
                  qrToken={cardFor.qrToken}
                  customerName={cardFor.name}
                  email={cardFor.email}
                  justAdded={cardFor.justAdded}
                  onDone={closePanel}
                />
              ) : cardError ? (
                <p role="alert" className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-[13px] text-red-800">
                  {cardError}
                </p>
              ) : (
                <>
                  <h2 className="-mt-6 text-[20px] font-extrabold tracking-tight text-brand-green">Add a customer</h2>
                  <p className="mt-1 text-[13px] text-brand-olive">
                    For someone at the counter who would rather not scan your QR. Next, they get their card.
                  </p>
                  <div className="mt-5">
                    <AddCustomerForm onAdded={(customer) => void openCard(customer, null, true)} />
                  </div>
                </>
              )}
            </div>
          ) : (
            <div role="dialog" aria-modal="true" aria-label="Import and export" className="absolute left-1/2 top-1/2 max-h-[90vh] w-[calc(100%-2rem)] max-w-2xl -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-[28px] bg-white shadow-2xl">
              <div className="flex justify-end px-4 pt-4">
                <button type="button" onClick={closePanel} aria-label="Close" className="grid h-9 w-9 place-items-center rounded-full text-brand-olive hover:bg-brand-cream">
                  ✕
                </button>
              </div>
              <div className="-mt-6">
                <CustomerImportExport programs={programs} />
              </div>
            </div>
          )}
        </div>
      ) : null}
    </div>
  );
}
