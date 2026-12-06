"use client";

import { useState, type FormEvent } from "react";
import type { PublicEnrolResult, PublicProgram } from "@onusclub/shared";
import { GoogleButton } from "@/components/google-button";
import { DateOfBirthInput } from "@/components/date-of-birth-input";

interface SuccessState {
  walletSaveUrl: string | null;
  /** Needed for the Apple pass link. See PublicEnrolResult.qrToken. */
  qrToken: string | null;
  existing: boolean;
}

// Same look as the dashboard's forms.
const labelClass = "mb-1.5 block text-[13px] font-semibold text-[#14271C]";
const inputClass =
  "block h-12 w-full rounded-2xl bg-[#f6f5f1] px-4 text-[15px] text-[#14271C] ring-1 ring-black/5 placeholder:text-[#5f6b58]/60 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#14271C]/30";

export function PublicEnrolForm({
  slug,
  programs,
  googleClientId,
  apiBase,
}: {
  slug: string;
  programs: PublicProgram[];
  /** "" when the deployment has no client id — then no button renders. */
  googleClientId: string;
  /**
   * Browser-facing API origin, for the Apple pass download.
   *
   * 🚨 Passed as a PROP, never read from `process.env` here. This is a client
   * component, and Next inlines NEXT_PUBLIC_* at BUILD time while compose
   * supplies env at RUNTIME — it would be "" in production. Same rule, and
   * the same CI guard, as the Google client id. See lib/google.ts.
   */
  apiBase: string;
}): JSX.Element {
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [birthday, setBirthday] = useState("");
  const [programId, setProgramId] = useState(programs[0]?.id ?? "");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  /**
   * Shown at the birthday field, not with the general errors.
   *
   * The general error block sits above the submit button, near the bottom of
   * the form. On a phone that is off-screen when someone taps the Google
   * button at the top — so a refused Google tap looked like nothing
   * happening at all, which is exactly what the café owner reported.
   */
  const [birthdayError, setBirthdayError] = useState<string | null>(null);
  const [success, setSuccess] = useState<SuccessState | null>(null);

  /**
   * Shared submit for both paths.
   *
   * `googleIdToken` is the only identity the server will read when present —
   * it ignores the name and email fields entirely in that case. So this does
   * not bother clearing them: it cannot matter, by design on the server side
   * rather than by discipline here.
   */
  async function enrol(googleIdToken?: string): Promise<void> {
    setError(null);

    // ⚠️ Checked HERE, not just via `required` on the inputs, because the
    // Google path never submits the form — one tap calls this directly, and
    // browser validation would be skipped entirely. Google returns no
    // birthday, so without this a Google customer would silently enrol
    // without one and never get a birthday offer.
    if (birthday.trim() === "") {
      setBirthdayError("Please pick the day, month and year first.");
      return;
    }
    setBirthdayError(null);

    setPending(true);
    const res = await fetch(`/api/public/${slug}/enrol`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        ...(googleIdToken ? { googleIdToken } : {}),
        name: name.trim() === "" ? undefined : name,
        phone: phone.trim() === "" ? undefined : phone.trim(),
        email: email.trim() === "" ? undefined : email.trim(),
        // Birthday still comes from the form on BOTH paths. Google does not
        // return one without an extra scope and a People API call, and most
        // accounts never set it — so this keeps feeding the birthday sweep.
        birthday: birthday.trim() === "" ? undefined : birthday.trim(),
        programId,
      }),
    });
    setPending(false);
    if (!res.ok) {
      const body = (await res.json().catch(() => ({}))) as { error?: string };
      setError(body.error ?? "could not sign up");
      return;
    }
    const data = (await res.json()) as PublicEnrolResult;
    setSuccess({
      walletSaveUrl: data.walletSaveUrl,
      qrToken: data.qrToken ?? null,
      existing: data.existing,
    });
  }

  async function onSubmit(e: FormEvent<HTMLFormElement>): Promise<void> {
    e.preventDefault();
    if (phone.trim() === "" && email.trim() === "") {
      setError("Add a phone or email so the café can recognise you.");
      return;
    }
    await enrol();
  }

  if (success) {
    return (
      <div className="space-y-4 text-center">
        <p className="ov-pop text-[44px] leading-none" aria-hidden>{success.existing ? "👋" : "🎉"}</p>
        <p className="text-[24px] font-extrabold tracking-tight text-[#14271C]">
          {success.existing ? "Welcome back!" : "You’re in!"}
        </p>
        <p className="text-sm text-brand-green">
          {success.existing
            ? "We already have a card for you. Add it to your wallet:"
            : "Tap below to save your loyalty card to your phone."}
        </p>
        {/*
          BOTH wallets, deliberately — Day 31.

          This screen offered only "Add to Google Wallet" from the day the
          public enrol flow shipped, while Apple Wallet had worked since
          Day 11-12 and /c/[qrToken] showed both buttons correctly. Every
          iPhone customer standing at a counter hit a dead end here.

          Both are shown rather than sniffing the user agent: detection fails
          in in-app browsers and on desktop, and a wrong guess hides the only
          button that would have worked. The customer knows which phone they
          are holding.
        */}
        {success.walletSaveUrl || success.qrToken ? (
          <div className="flex flex-col sm:flex-row gap-2 justify-center">
            {success.walletSaveUrl ? (
              <a
                href={success.walletSaveUrl}
                className="inline-flex h-12 items-center justify-center rounded-full bg-[#14271C] px-6 text-[14px] font-bold text-white hover:bg-[#0d1c13]"
              >
                Add to Google Wallet
              </a>
            ) : null}
            {success.qrToken ? (
              <a
                href={`${apiBase}/v1/public/c/${success.qrToken}/apple-pass`}
                className="inline-flex h-12 items-center justify-center rounded-full bg-black px-6 text-[14px] font-bold text-white hover:bg-[#222]"
              >
                Add to Apple Wallet
              </a>
            ) : null}
          </div>
        ) : (
          <p className="text-sm text-brand-olive">
            Wallet save link is not available yet. Please ask the café for assistance.
          </p>
        )}
        {success.qrToken ? (
          <p className="text-xs text-brand-olive">
            Or{" "}
            <a
              href={`/c/${success.qrToken}`}
              className="underline underline-offset-4 hover:text-brand-green"
            >
              open your card in the browser
            </a>{" "}
            — it works on any phone.
          </p>
        ) : null}
        <p className="text-xs text-brand-olive">
          After saving, show the pass on your next visit and the staff will stamp it.
        </p>
      </div>
    );
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4">
      {/* Here rather than on the page, so it goes away once they have joined. */}
      <div className="pb-1">
        <h2 className="text-[20px] font-extrabold tracking-tight text-[#14271C]">Get your card</h2>
        <p className="mt-1 text-[13px] text-[#5f6b58]">Takes 20 seconds. Your first stamp comes on your next visit.</p>
      </div>
      {programs.length > 1 ? (
        <div>
          <label className="block text-sm font-medium text-brand-green">
            Pick a card
          </label>
          <div className="mt-2 space-y-2">
            {programs.map((p) => (
              <label
                key={p.id}
                className={
                  "flex items-start gap-3 rounded-lg border p-3 cursor-pointer transition-colors " +
                  (programId === p.id
                    ? "border-brand-green bg-brand-cream"
                    : "border-brand-green/10 hover:bg-brand-cream/40")
                }
              >
                <input
                  type="radio"
                  name="program"
                  value={p.id}
                  checked={programId === p.id}
                  onChange={() => setProgramId(p.id)}
                  className="mt-1 accent-brand-green"
                />
                <span className="text-sm">
                  <span className="font-medium text-brand-green">{p.name}</span>
                  <br />
                  <span className="text-brand-olive">
                    {p.stampsRequired} stamps → {p.rewardText}
                  </span>
                </span>
              </label>
            ))}
          </div>
        </div>
      ) : null}
      {/*
        Form first, Google below with no "or" divider: the owner's choice for
        both signup pages. The birthday is REQUIRED on both paths (Google does
        not return one), so it stays above the Google button: someone who
        taps Google has already filled it, and is not refused and sent
        hunting for the field.
      */}
      <div>
        <label htmlFor="enrol-name" className={labelClass}>Your name</label>
        <input
          required
          id="enrol-name"
          autoComplete="name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          className={inputClass}
          placeholder="e.g. Emma de Vries"
        />
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div className="min-w-0">
          <label htmlFor="enrol-phone" className={labelClass}>Phone</label>
          <input
            id="enrol-phone"
            autoComplete="tel"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            inputMode="tel"
            className={inputClass}
            placeholder="+31 6 …"
          />
        </div>
        <div className="min-w-0">
          <label htmlFor="enrol-email" className={labelClass}>Email</label>
          <input
            type="email"
            id="enrol-email"
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className={inputClass}
            placeholder="you@example.com"
          />
        </div>
      </div>
      <p className="-mt-2 text-[12px] text-[#5f6b58]">Phone or email is enough, so we know it’s you next time.</p>

      <div>
        {/* Points at the Day select, the first control in the group. */}
        <label htmlFor="enrol-dob-day" className={labelClass}>
          Your birthday
        </label>
        <DateOfBirthInput value={birthday} onChange={setBirthday} disabled={pending} required idPrefix="enrol-dob" />
        {birthdayError ? (
          <p className="mt-1.5 text-[12px] font-semibold text-red-700">{birthdayError}</p>
        ) : (
          <p className="mt-1 text-[12px] text-[#5f6b58]">🎂 So we can treat you on your birthday.</p>
        )}
      </div>

      {error ? (
        <div role="alert" className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-[13px] text-red-800">
          {error}
        </div>
      ) : null}
      <button
        type="submit"
        disabled={pending}
        className="inline-flex h-[52px] w-full items-center justify-center rounded-full bg-[#14271C] text-[15px] font-bold text-white transition-colors hover:bg-[#0d1c13] disabled:opacity-50"
      >
        {pending ? "Creating your card…" : "Get my card →"}
      </button>

      {googleClientId !== "" ? (
        <div className="space-y-1.5 pt-1">
          <GoogleButton
            clientId={googleClientId}
            onCredential={(idToken) => enrol(idToken)}
            text="continue_with"
            disabled={pending}
          />
          <p className="text-center text-[11.5px] text-[#5f6b58]">
            Google fills in your name and email. Add your birthday above first.
          </p>
        </div>
      ) : null}
    </form>
  );
}
