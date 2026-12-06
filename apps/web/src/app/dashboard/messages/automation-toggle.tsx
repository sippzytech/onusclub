"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

/**
 * The two messages that send themselves, shown as what the customer gets,
 * with one switch for both (merchants.crons_enabled, which the daily sweeps
 * check). The texts are the ones in messaging/operations.ts.
 *
 * Campaigns are free now, so the old "lock premium again" testing link is
 * gone: premium no longer gates anything here.
 */
export function AutomationToggle({
  cronsEnabled,
  businessName,
}: {
  cronsEnabled: boolean;
  businessName: string;
}): JSX.Element {
  const router = useRouter();
  const [enabled, setEnabled] = useState(cronsEnabled);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function toggle(): Promise<void> {
    const next = !enabled;
    setEnabled(next); // optimistic
    setPending(true);
    setError(null);
    const res = await fetch("/api/me/preferences", {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ cronsEnabled: next }),
    });
    setPending(false);
    if (!res.ok) {
      setEnabled(!next);
      setError("We couldn’t change that. Please try again.");
      return;
    }
    router.refresh();
  }

  const AUTOS = [
    {
      emoji: "🎂",
      title: "Birthday treat",
      when: "On their birthday, at 08:00",
      header: `Happy birthday from ${businessName} 🎉`,
      body: "Drop in this week and we'll add 2 bonus stamps to your card.",
      // Nothing adds these automatically (messaging/operations.ts only sends
      // the text), so the owner has to know the promise is theirs to keep.
      note: "When they come in, add the 2 bonus stamps from their customer panel.",
    },
    {
      emoji: "👋",
      title: "We miss you",
      when: "After 30 days without a visit, at 10:00",
      header: `We miss you at ${businessName}`,
      body: "Your loyalty card still has stamps waiting. See you soon?",
      note: null,
    },
  ];

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-[20px] font-extrabold tracking-tight text-brand-green">Messages that send themselves</h2>
          <p className="mt-1 text-[13px] text-brand-olive">
            {enabled ? "On. They go out by themselves, no work needed." : "Off. Switch on and these go out by themselves."}
          </p>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={enabled}
          aria-label="Automatic messages"
          disabled={pending}
          onClick={() => void toggle()}
          className={`relative h-8 w-14 shrink-0 rounded-full transition-colors disabled:opacity-60 ${enabled ? "bg-brand-green" : "bg-brand-green/20"}`}
        >
          <span className={`absolute top-1 h-6 w-6 rounded-full bg-white shadow transition-all ${enabled ? "left-7" : "left-1"}`} />
        </button>
      </div>
      {error ? <p role="alert" className="mt-2 text-[12.5px] text-red-700">{error}</p> : null}

      <div className={`mt-4 grid gap-3 sm:grid-cols-2 transition-opacity ${enabled ? "" : "opacity-55"}`}>
        {AUTOS.map((a) => (
          <div key={a.title} className="rounded-[20px] bg-brand-cream/60 p-4">
            <div className="flex items-center gap-2.5">
              <span aria-hidden className="grid h-9 w-9 place-items-center rounded-full bg-white text-[18px] shadow-sm">{a.emoji}</span>
              <div>
                <p className="text-[14px] font-bold text-brand-green">{a.title}</p>
                <p className="text-[11.5px] text-brand-olive">{a.when}</p>
              </div>
              <span className={`ml-auto rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${enabled ? "bg-[#D6E6CF] text-brand-green" : "bg-brand-green/10 text-brand-olive"}`}>
                {enabled ? "On" : "Off"}
              </span>
            </div>
            {/* What lands on their phone */}
            <div className="mt-3 rounded-2xl bg-brand-green p-3 text-brand-cream">
              <p className="truncate text-[12.5px] font-semibold">{a.header}</p>
              <p className="mt-0.5 text-[12px] text-brand-cream/75">{a.body}</p>
            </div>
            {a.note ? <p className="mt-2 text-[11.5px] text-brand-olive">{a.note}</p> : null}
          </div>
        ))}
      </div>
    </div>
  );
}
