"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import type { MessageFeedItem } from "@onusclub/shared";

const POLL_INTERVAL_MS = 2500;

function relativeTime(iso: string): string {
  const diffMs = Date.now() - new Date(iso).getTime();
  const sec = Math.floor(diffMs / 1000);
  if (sec < 60) return `${sec}s ago`;
  const min = Math.floor(sec / 60);
  if (min < 60) return `${min}m ago`;
  const hr = Math.floor(min / 60);
  if (hr < 24) return `${hr}h ago`;
  const day = Math.floor(hr / 24);
  return `${day}d ago`;
}

function percent(item: MessageFeedItem): number {
  const total = item.scanned;
  if (total === 0) return item.status === "running" ? 0 : 100;
  const done = item.sent + item.failed;
  return Math.min(100, Math.round((done / total) * 100));
}

function StatusBadge({ item }: { item: MessageFeedItem }): JSX.Element {
  if (item.status === "running") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-brand-gold/20 px-2 py-0.5 text-xs font-semibold text-[#7a5414]">
        <span className="h-1.5 w-1.5 rounded-full bg-brand-gold animate-pulse" />
        Sending
      </span>
    );
  }
  if (item.status === "failed") {
    return (
      <span className="rounded-full bg-red-100 px-2 py-0.5 text-xs text-red-800">
        Crashed
      </span>
    );
  }
  if (item.failed > 0) {
    return (
      <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs text-amber-800">
        Done · {item.failed} failed
      </span>
    );
  }
  return (
    <span className="rounded-full bg-[#D6E6CF] px-2 py-0.5 text-xs font-semibold text-brand-green">
      Done
    </span>
  );
}

function iconFor(item: MessageFeedItem): string {
  if (item.kind === "broadcast") return "📢";
  if (item.sweepType === "birthday") return "🎂";
  return "⏰";
}

function detailHref(item: MessageFeedItem): string {
  return item.kind === "broadcast"
    ? `/dashboard/messages/broadcast/${item.id}`
    : `/dashboard/messages/sweep/${item.id}`;
}

export function MessagesFeed({
  initialItems,
}: {
  initialItems: MessageFeedItem[];
}): JSX.Element {
  const [items, setItems] = useState<MessageFeedItem[]>(initialItems);
  // A send refreshes the page; take the new list, or the message just sent
  // would not appear until a reload.
  useEffect(() => setItems(initialItems), [initialItems]);
  const hasRunning = items.some((i) => i.status === "running");

  // Poll while anything is still running. As soon as everything settles,
  // back off — saves the api a steady drip of requests when nothing's
  // happening.
  useEffect(() => {
    if (!hasRunning) return;
    const t = setInterval(async () => {
      try {
        const res = await fetch("/api/messages-feed", { cache: "no-store" });
        if (!res.ok) return;
        const data = (await res.json()) as { items: MessageFeedItem[] };
        setItems(data.items);
      } catch {
        // ignore transient
      }
    }, POLL_INTERVAL_MS);
    return () => clearInterval(t);
  }, [hasRunning]);

  if (items.length === 0) {
    return (
      <div className="rounded-2xl bg-brand-cream/60 px-5 py-8 text-center">
        <p className="text-[15px] font-semibold text-brand-green">Nothing sent yet</p>
        <p className="mt-1 text-[13px] text-brand-olive">Your first message will show here, with how many it reached.</p>
      </div>
    );
  }

  return (
    <ul className="divide-y divide-brand-green/5 overflow-hidden rounded-2xl ring-1 ring-brand-green/10">
      {items.map((item) => {
        const pct = percent(item);
        return (
          <li
            key={`${item.kind}-${item.id}`}
            className="bg-white text-sm"
          >
            <Link href={detailHref(item)} className="block px-4 py-3.5 hover:bg-brand-cream/40">
              <div className="flex items-center justify-between gap-4">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span aria-hidden className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-brand-cream text-[15px]">{iconFor(item)}</span>
                    <span className="truncate font-semibold text-brand-green">
                      {item.header}
                    </span>
                    <StatusBadge item={item} />
                  </div>
                  {item.body ? (
                    <p className="mt-1 line-clamp-1 pl-10 text-[13px] text-brand-olive">{item.body}</p>
                  ) : null}
                  <p className="mt-1 pl-10 text-[12px] tabular-nums text-brand-olive/80">
                    {relativeTime(item.startedAt)} · reached {item.sent}
                    {item.failed > 0 ? ` · ${item.failed} didn’t arrive` : ""}
                  </p>
                </div>
              </div>
              {item.status === "running" ? (
                <div className="mt-3">
                  <div className="h-2 overflow-hidden rounded-full bg-brand-green/10">
                    <div
                      className="h-2 bg-brand-gold transition-all duration-300"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                  <p className="mt-1 text-[12px] tabular-nums text-brand-olive">Sending… {pct}%</p>
                </div>
              ) : null}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
