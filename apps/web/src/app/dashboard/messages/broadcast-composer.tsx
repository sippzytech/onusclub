"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import type { CampaignDraft, CampaignDraftResponse, DraftLanguage, Program, RfmSegment } from "@onusclub/shared";

/**
 * Write a message and send it to the lock screens of customers who have the
 * card. Rebuilt in the style of the rest of the dashboard: who gets it as
 * one-tap chips with counts, ready-made ideas, the two text fields, and a
 * lock screen beside them that shows the message as it is typed.
 *
 * The sending, the audience filter and the AI drafts are unchanged: the same
 * POST /api/broadcasts body and the same /api/broadcast-drafts call.
 */

export type AudienceId = "all" | RfmSegment | "birthdays";

export interface AudienceCounts {
  all: number;
  birthdays: number;
  champions: number;
  promising: number;
  new: number;
  at_risk: number;
  sleeping: number;
  lost: number;
}

const AUDIENCES: { id: AudienceId; label: string; hint: string }[] = [
  { id: "all", label: "Everyone", hint: "Every customer with an active card." },
  { id: "champions", label: "Champions", hint: "Your best regulars. Thank them, or ask for a review." },
  { id: "promising", label: "Promising", hint: "Coming back, not yet regulars. A nudge helps." },
  { id: "new", label: "New", hint: "One visit so far. The second visit is the one that counts." },
  { id: "at_risk", label: "At risk", hint: "Used to come often, gone quiet. Worth a win-back." },
  { id: "sleeping", label: "Sleeping", hint: "Occasional visitors who drifted away." },
  { id: "birthdays", label: "🎂 Birthdays", hint: "Customers with a birthday this month." },
];

const IDEAS: { emoji: string; label: string; header: (n: string) => string; body: string }[] = [
  { emoji: "☕", label: "Friday special", header: (n) => `Friday special at ${n}`, body: "Show your card this Friday and get 20% off any drink." },
  { emoji: "🥐", label: "Something new", header: (n) => `New at ${n}`, body: "We just added something new to the menu. Come and try it, and collect a stamp." },
  { emoji: "👋", label: "We miss you", header: (n) => `We miss you at ${n}`, body: "It's been a while! Pop in this week, your stamps are waiting." },
  { emoji: "⭐", label: "Double stamps", header: () => "Double stamps today", body: "Every visit today gets two stamps on your card. See you soon!" },
  { emoji: "🔒", label: "Closed today", header: (n) => `${n} is closed today`, body: "Sorry, we're closed today. See you tomorrow!" },
];

const HEADER_MAX = 60;
const BODY_MAX = 200;

export function BroadcastComposer({
  aiAvailable,
  initialSegment,
  businessName,
  logoUrl,
  counts,
}: {
  /** False when the deployment has no Anthropic key: then no AI button. */
  aiAvailable: boolean;
  /** From the Overview's customer groups ("Message them"). */
  initialSegment?: string;
  businessName: string;
  logoUrl: string | null;
  counts: AudienceCounts;
}): JSX.Element {
  const router = useRouter();
  const [audience, setAudience] = useState<AudienceId>(
    (AUDIENCES.some((a) => a.id === initialSegment) ? initialSegment : "all") as AudienceId
  );
  const [header, setHeader] = useState("");
  const [body, setBody] = useState("");
  // "More filters": the two that are not groups.
  const [more, setMore] = useState(false);
  const [minStamps, setMinStamps] = useState("");
  const [programId, setProgramId] = useState("");
  const [programs, setPrograms] = useState<Program[]>([]);
  const programsLoaded = useRef(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sentTo, setSentTo] = useState<number | null>(null);

  // AI drafts
  const [aiOpen, setAiOpen] = useState(false);
  const [occasion, setOccasion] = useState("");
  const [language, setLanguage] = useState<DraftLanguage>("nl");
  const [drafts, setDrafts] = useState<CampaignDraft[]>([]);
  const [drafting, setDrafting] = useState(false);
  const [draftError, setDraftError] = useState<string | null>(null);

  const segment: RfmSegment | null =
    audience !== "all" && audience !== "birthdays" ? (audience as RfmSegment) : null;
  const narrowed = more && (minStamps.trim() !== "" || programId !== "");
  const count = counts[audience];

  useEffect(() => {
    if (!more || programsLoaded.current) return;
    programsLoaded.current = true;
    fetch("/api/programs-list")
      .then((r) => (r.ok ? r.json() : { programs: [] }))
      .then((data: { programs: Program[] }) => setPrograms(data.programs ?? []))
      .catch(() => undefined);
  }, [more]);

  async function onDraft(): Promise<void> {
    setDrafting(true);
    setDraftError(null);
    const res = await fetch("/api/broadcast-drafts", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        // Written for the audience that will receive it.
        ...(segment ? { rfmSegment: segment } : {}),
        ...(more && programId !== "" ? { programId } : {}),
        ...(occasion.trim() !== "" ? { occasion: occasion.trim() } : {}),
        language,
      }),
    });
    setDrafting(false);
    if (!res.ok) {
      const errBody = (await res.json().catch(() => ({}))) as { error?: string };
      setDraftError(errBody.error ?? "Couldn’t write ideas right now. Please try again.");
      return;
    }
    const data = (await res.json()) as CampaignDraftResponse;
    setDrafts(data.drafts);
  }

  async function onSubmit(e: FormEvent<HTMLFormElement>): Promise<void> {
    e.preventDefault();
    if (header.trim() === "" || body.trim() === "") {
      setError("Add a title and a message first.");
      return;
    }
    const who = narrowed ? "the customers who match" : `${count} customer${count === 1 ? "" : "s"}`;
    if (!window.confirm(`Send “${header.trim()}” to ${who} now?\n\nIt appears on their lock screen.`)) return;
    setPending(true);
    setError(null);
    const filter = {
      ...(segment ? { rfmSegment: segment } : {}),
      ...(audience === "birthdays" ? { withBirthdayThisMonth: true } : {}),
      ...(more && minStamps.trim() !== "" ? { minLifetimeStamps: Number(minStamps) } : {}),
      ...(more && programId !== "" ? { programId } : {}),
    };
    const res = await fetch("/api/broadcasts", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        header: header.trim(),
        body: body.trim(),
        audienceFilter: Object.keys(filter).length > 0 ? filter : undefined,
      }),
    });
    setPending(false);
    if (!res.ok) {
      const errBody = (await res.json().catch(() => ({}))) as { error?: string };
      setError(errBody.error ?? "We couldn’t send it. Please try again.");
      return;
    }
    setSentTo(narrowed ? -1 : count);
    setHeader("");
    setBody("");
    setDrafts([]);
    setOccasion("");
    router.refresh();
    setTimeout(() => setSentTo(null), 5000);
  }

  // Set after mount: the server renders in its own timezone, so a date
  // computed during render can differ from the browser's around midnight and
  // React reports a hydration mismatch.
  const [today, setToday] = useState("");
  useEffect(() => {
    setToday(new Date().toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" }));
  }, []);
  const initials =
    businessName
      .split(/\s+/)
      .map((w) => w[0])
      .slice(0, 2)
      .join("")
      .toUpperCase() || "OC";
  const hint = AUDIENCES.find((a) => a.id === audience)?.hint ?? "";

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1fr_340px] lg:items-start [&>*]:min-w-0">
      <form onSubmit={onSubmit} className="space-y-7" noValidate>
        {/* 1. Who */}
        <fieldset>
          <legend className="flex items-center gap-2 text-[15px] font-bold text-brand-green">
            <span className="grid h-6 w-6 place-items-center rounded-full bg-brand-green text-[12px] text-brand-cream">1</span>
            Who gets it?
          </legend>
          <div className="mt-3 flex flex-wrap gap-2">
            {AUDIENCES.map((a) => {
              const on = audience === a.id;
              const n = counts[a.id];
              return (
                <button
                  key={a.id}
                  type="button"
                  aria-pressed={on}
                  onClick={() => setAudience(a.id)}
                  className={`rounded-full px-3.5 py-2 text-[13px] font-semibold transition-colors ${
                    on ? "bg-brand-green text-brand-cream" : "bg-white text-brand-green ring-1 ring-brand-green/15 hover:ring-brand-gold"
                  }`}
                >
                  {a.label} <span className={on ? "text-brand-cream/60" : "text-brand-olive"}>{n}</span>
                </button>
              );
            })}
          </div>
          <p className="mt-2 text-[12.5px] text-brand-olive">{hint}</p>
          <button
            type="button"
            onClick={() => setMore((m) => !m)}
            className="mt-2 text-[12.5px] font-semibold text-brand-green underline-offset-4 hover:underline"
          >
            {more ? "− Fewer filters" : "+ More filters"}
          </button>
          {more ? (
            <div className="mt-3 grid gap-3 rounded-2xl bg-brand-cream/60 p-4 sm:grid-cols-2">
              <label className="block text-[12.5px] font-semibold text-brand-green">
                At least this many stamps, ever
                <input
                  type="number"
                  min={0}
                  value={minStamps}
                  onChange={(e) => setMinStamps(e.target.value)}
                  placeholder="e.g. 5"
                  className="mt-1 block h-11 w-full rounded-xl bg-white px-3 text-[14px] font-normal ring-1 ring-brand-green/10 focus:outline-none focus:ring-brand-green/30"
                />
              </label>
              <label className="block text-[12.5px] font-semibold text-brand-green">
                Only this offer
                <select
                  value={programId}
                  onChange={(e) => setProgramId(e.target.value)}
                  className="mt-1 block h-11 w-full rounded-xl bg-white px-3 text-[14px] font-normal ring-1 ring-brand-green/10 focus:outline-none"
                >
                  <option value="">Any offer</option>
                  {programs.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </label>
            </div>
          ) : null}
        </fieldset>

        {/* 2. What */}
        <fieldset>
          <legend className="flex items-center gap-2 text-[15px] font-bold text-brand-green">
            <span className="grid h-6 w-6 place-items-center rounded-full bg-brand-green text-[12px] text-brand-cream">2</span>
            What do you want to say?
          </legend>
          <p className="mt-2 text-[12.5px] text-brand-olive">Start from an idea, or write your own.</p>
          <div className="mt-2 flex flex-wrap gap-2">
            {IDEAS.map((idea) => (
              <button
                key={idea.label}
                type="button"
                onClick={() => {
                  setHeader(idea.header(businessName).slice(0, HEADER_MAX));
                  setBody(idea.body);
                }}
                className="rounded-full bg-brand-cream px-3 py-1.5 text-[12.5px] font-semibold text-brand-green transition-colors hover:bg-brand-gold/25"
              >
                <span aria-hidden>{idea.emoji}</span> {idea.label}
              </button>
            ))}
            {aiAvailable ? (
              <button
                type="button"
                onClick={() => setAiOpen((o) => !o)}
                className="rounded-full bg-brand-green px-3 py-1.5 text-[12.5px] font-semibold text-brand-cream hover:bg-brand-green-deep"
              >
                ✨ Write it for me
              </button>
            ) : null}
          </div>

          {aiOpen && aiAvailable ? (
            <div className="mt-3 rounded-2xl bg-brand-cream/60 p-4">
              <div className="flex flex-wrap items-center gap-2">
                <input
                  value={occasion}
                  maxLength={200}
                  onChange={(e) => setOccasion(e.target.value)}
                  placeholder="What's it about? e.g. new winter menu (optional)"
                  className="h-10 min-w-0 flex-1 rounded-xl bg-white px-3 text-[13.5px] ring-1 ring-brand-green/10 focus:outline-none focus:ring-brand-green/30"
                />
                <div className="inline-flex rounded-full bg-white p-1 text-[12px] font-semibold ring-1 ring-brand-green/10">
                  {(["nl", "en"] as const).map((code) => (
                    <button
                      key={code}
                      type="button"
                      onClick={() => setLanguage(code)}
                      className={`rounded-full px-3 py-1 ${language === code ? "bg-brand-green text-brand-cream" : "text-brand-olive"}`}
                    >
                      {code === "nl" ? "Nederlands" : "English"}
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() => void onDraft()}
                  disabled={drafting}
                  className="h-10 rounded-full bg-brand-gold px-4 text-[13px] font-bold text-brand-green disabled:opacity-60"
                >
                  {drafting ? "Writing…" : "Write ideas"}
                </button>
              </div>
              {draftError ? <p className="mt-2 text-[12.5px] text-amber-800">{draftError}</p> : null}
              {drafts.length > 0 ? (
                <div className="mt-3 grid gap-2">
                  {drafts.map((d, i) => (
                    <button
                      key={i}
                      type="button"
                      onClick={() => {
                        setHeader(d.header);
                        setBody(d.body);
                      }}
                      className="rounded-xl bg-white p-3 text-left ring-1 ring-brand-green/10 hover:ring-brand-green/40"
                    >
                      <span className="block text-[13.5px] font-semibold text-brand-green">{d.header}</span>
                      <span className="mt-0.5 block text-[12.5px] text-brand-olive">{d.body}</span>
                    </button>
                  ))}
                  <p className="text-[11.5px] text-brand-olive">Written by AI. Tap one to use it, and read it before you send.</p>
                </div>
              ) : null}
            </div>
          ) : null}

          <label className="mt-4 block">
            <span className="flex items-baseline justify-between text-[13px] font-semibold text-brand-green">
              Title <span className="text-[11.5px] font-normal tabular-nums text-brand-olive">{header.length}/{HEADER_MAX}</span>
            </span>
            <input
              value={header}
              maxLength={HEADER_MAX}
              onChange={(e) => setHeader(e.target.value)}
              placeholder="Friday special: 20% off all drinks"
              className="mt-1.5 block h-12 w-full rounded-2xl bg-white px-4 text-[15px] text-brand-green ring-1 ring-brand-green/15 placeholder:text-brand-olive/50 focus:outline-none focus:ring-2 focus:ring-brand-green/30"
            />
          </label>
          <label className="mt-3 block">
            <span className="flex items-baseline justify-between text-[13px] font-semibold text-brand-green">
              Message <span className="text-[11.5px] font-normal tabular-nums text-brand-olive">{body.length}/{BODY_MAX}</span>
            </span>
            <textarea
              value={body}
              maxLength={BODY_MAX}
              rows={3}
              onChange={(e) => setBody(e.target.value)}
              placeholder="Show your card and we'll knock 20% off any drink this Friday."
              className="mt-1.5 block w-full rounded-2xl bg-white px-4 py-3 text-[15px] text-brand-green ring-1 ring-brand-green/15 placeholder:text-brand-olive/50 focus:outline-none focus:ring-2 focus:ring-brand-green/30"
            />
          </label>
        </fieldset>

        {error ? (
          <p role="alert" className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-[13px] text-red-800">
            {error}
          </p>
        ) : null}
        {sentTo !== null ? (
          <p role="status" className="ov-pop rounded-2xl bg-[#D6E6CF] px-4 py-3 text-[14px] font-semibold text-brand-green">
            🚀 On its way{sentTo >= 0 ? ` to ${sentTo} customer${sentTo === 1 ? "" : "s"}` : ""}. Progress is in the history below.
          </p>
        ) : null}

        {/* 3. Send */}
        <div>
          <button
            type="submit"
            disabled={pending || (count === 0 && !narrowed)}
            className="inline-flex h-14 w-full items-center justify-center gap-2 rounded-full bg-brand-green text-[16px] font-bold text-brand-cream shadow-[0_18px_40px_-20px_rgba(13,28,19,0.8)] transition-colors hover:bg-brand-green-deep disabled:opacity-50"
          >
            {pending
              ? "Sending…"
              : narrowed
                ? "Send to matching customers"
                : count === 0
                  ? "Nobody in this group yet"
                  : `Send to ${count} customer${count === 1 ? "" : "s"}`}
            {!pending && count > 0 ? <span aria-hidden>→</span> : null}
          </button>
          <p className="mt-2 text-center text-[11.5px] text-brand-olive">
            Customers can mute a café’s notifications in their Wallet at any time.
          </p>
        </div>
      </form>

      {/* Live lock screen */}
      <div className="lg:sticky lg:top-28">
        <div className="relative overflow-hidden rounded-[28px] bg-brand-green px-5 pb-7 pt-5">
          <span aria-hidden className="pointer-events-none absolute -right-16 -top-16 h-56 w-56 rounded-full bg-[radial-gradient(circle,rgba(176,137,79,0.4),transparent_65%)]" />
          <p className="relative flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.14em] text-brand-cream/70">
            <span className="h-1.5 w-1.5 rounded-full bg-brand-gold" />
            On their phone
          </p>
          <div className="relative mx-auto mt-4 w-full max-w-[280px] rounded-[40px] bg-[#0d1a12] p-2.5 shadow-2xl ring-1 ring-white/10">
            <div className="relative overflow-hidden rounded-[32px] bg-[radial-gradient(120%_80%_at_50%_0%,#2f5a43_0%,#14271C_55%,#0b150f_100%)] px-3.5 pb-24 pt-10 text-center text-white">
              <span aria-hidden className="absolute left-1/2 top-2.5 h-5 w-20 -translate-x-1/2 rounded-full bg-black" />
              <p className="h-4 text-[12px] font-medium text-white/75">{today}</p>
              <p className="text-[54px] font-semibold leading-none tracking-tight">9:41</p>
              <div key={`${header}|${body}`} className="ov-rise mt-6 rounded-2xl bg-white/15 p-3 text-left backdrop-blur">
                <div className="flex items-center gap-2">
                  <span className="grid h-6 w-6 shrink-0 place-items-center overflow-hidden rounded-md bg-brand-cream text-[9px] font-bold text-brand-green">
                    {logoUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element -- the api's public URL.
                      <img src={logoUrl} alt="" className="h-full w-full object-contain" />
                    ) : (
                      initials
                    )}
                  </span>
                  <span className="truncate text-[11px] font-semibold uppercase tracking-wide text-white/70">{businessName}</span>
                  <span className="ml-auto text-[10.5px] text-white/50">now</span>
                </div>
                <p className="mt-1.5 truncate text-[13px] font-semibold">{header.trim() || "Your title"}</p>
                <p className="mt-0.5 line-clamp-3 text-[12.5px] leading-snug text-white/85">
                  {body.trim() || "Your message shows here as you type."}
                </p>
              </div>
            </div>
          </div>
          <p className="relative mt-4 text-center text-[12px] text-brand-cream/60">
            It lands on the lock screen, even when the phone is asleep.
          </p>
        </div>
      </div>
    </div>
  );
}
