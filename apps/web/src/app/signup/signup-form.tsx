"use client";

import { useState, type FormEvent } from "react";
import { GoogleButton } from "@/components/google-button";
import { ErrorNote, Field, PasswordInput, inputClass, primaryButtonClass } from "@/components/auth/auth-ui";

interface SignupResponse {
  ok?: boolean;
  error?: string;
}

/**
 * Where a BRAND NEW café lands.
 *
 * Not the dashboard. A real owner signing up was dropped straight into the
 * finished product — nine nav items, four empty stat cards and a QR code for
 * a signup page that had nothing to sign up to — with no indication of what
 * to do first. Setup asks one question at a time and hands over the full
 * dashboard at the end.
 *
 * ⚠️ Only for accounts being CREATED. A Google tap that turns out to match
 * an existing account is a login, and goes to /dashboard like any other.
 */
const SETUP_PATH = "/dashboard/setup";

export function SignupForm({ googleClientId }: { googleClientId: string }): JSX.Element {
  // Two steps: who the business is, then how they will sign in. Splitting it
  // keeps each screen short, and means Google can be offered on step 2 with
  // the business name already known, so a Google signup finishes in one tap.
  const [step, setStep] = useState<1 | 2>(1);
  const [businessName, setBusinessName] = useState("");
  const [ownerName, setOwnerName] = useState("");
  const [ownerEmail, setOwnerEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function onContinue(e: FormEvent<HTMLFormElement>): void {
    e.preventDefault();
    setError(null);
    if (businessName.trim() === "") {
      setError("Please add your business name.");
      return;
    }
    if (ownerName.trim() === "") {
      setError("Please add your name.");
      return;
    }
    setStep(2);
  }

  /**
   * Google on step 2. The api answers the first call with either a login (the
   * address already has an account) or needs_business_name, which we answer
   * straight away with the name from step 1 — same token, second call. Name
   * and email come from the verified token, never from this form.
   */
  async function onGoogle(idToken: string): Promise<void> {
    setError(null);
    setPending(true);
    const first = await fetch("/api/auth/google", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ idToken }),
    });
    if (!first.ok) {
      const body = (await first.json().catch(() => ({}))) as { error?: string };
      setError(body.error ?? "could not sign up with Google");
      setPending(false);
      return;
    }
    const data = (await first.json()) as { status: string };
    if (data.status !== "needs_business_name") {
      // Already had an account — signing up is just signing in, so this one
      // does NOT go to setup. They have been here before.
      window.location.href = "/dashboard";
      return;
    }
    const created = await fetch("/api/auth/google", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ idToken, businessName: businessName.trim() }),
    });
    if (!created.ok) {
      const body = (await created.json().catch(() => ({}))) as { error?: string };
      setError(body.error ?? "could not create account — try Google again");
      setPending(false);
      return;
    }
    window.location.href = SETUP_PATH;
  }

  async function onSubmit(e: FormEvent<HTMLFormElement>): Promise<void> {
    e.preventDefault();
    setError(null);
    if (password.length < 8) {
      setError("Password must be at least 8 characters.");
      return;
    }
    if (password !== confirm) {
      setError("Passwords don't match.");
      return;
    }
    setPending(true);
    const res = await fetch("/api/signup", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        businessName: businessName.trim(),
        ownerEmail,
        password,
        ownerName: ownerName.trim(),
      }),
    });
    if (!res.ok) {
      const body = (await res.json().catch(() => ({}))) as { error?: string };
      setError(body.error ?? "could not create account");
      setPending(false);
      return;
    }
    window.location.href = SETUP_PATH;
  }

  const progress = (
    <div className="mb-6">
      <div className="flex gap-2" aria-hidden>
        {[1, 2].map((n) => (
          <span key={n} className={`h-1.5 flex-1 rounded-full transition-colors ${n <= step ? "bg-brand-gold" : "bg-brand-green/10"}`} />
        ))}
      </div>
      <p className="mt-2 text-xs font-semibold text-brand-olive">
        Step {step} of 2 · {step === 1 ? "Your business" : "Your login"}
      </p>
    </div>
  );

  // htmlFor/id on every field: without the association a screen reader reads
  // unlabelled boxes, and the e2e signup test finds each field by its label.
  if (step === 1) {
    return (
      <form onSubmit={onContinue} className="space-y-4" noValidate>
        {progress}
        <Field id="signup-business" label="Business name" hint="Shown on your customers’ loyalty card.">
          <input
            id="signup-business"
            autoComplete="organization"
            required
            autoFocus
            value={businessName}
            onChange={(e) => setBusinessName(e.target.value)}
            className={inputClass}
            placeholder="e.g. Café Bloom"
          />
        </Field>
        <Field id="signup-name" label="Your name">
          <input
            id="signup-name"
            autoComplete="name"
            required
            value={ownerName}
            onChange={(e) => setOwnerName(e.target.value)}
            className={inputClass}
            placeholder="e.g. Emma de Vries"
          />
        </Field>
        {error ? <ErrorNote>{error}</ErrorNote> : null}
        <button type="submit" className={primaryButtonClass}>
          Continue
        </button>
      </form>
    );
  }

  return (
    <div className="space-y-4">
      {progress}
      <div className="flex items-center justify-between rounded-xl bg-brand-cream/70 px-4 py-3 text-sm">
        <span className="min-w-0 truncate">
          <span className="font-semibold text-brand-green">{businessName.trim()}</span>
          <span className="text-brand-olive"> · {ownerName.trim()}</span>
        </span>
        <button
          type="button"
          onClick={() => {
            setStep(1);
            setError(null);
          }}
          className="shrink-0 text-xs font-semibold text-brand-gold hover:text-brand-green"
        >
          Edit
        </button>
      </div>

      {/* The form comes first and Google sits under the primary button, with
          no "or" divider: most owners fill the form, and a Google button on
          top read as a competing choice. The password form stays complete —
          Google will not run in an embedded webview, and not every owner
          wants a Google account on their business. */}
      <form onSubmit={onSubmit} className="space-y-4">
        <Field id="signup-email" label="Your email">
          <input
            id="signup-email"
            autoComplete="email"
            required
            autoFocus
            type="email"
            value={ownerEmail}
            onChange={(e) => setOwnerEmail(e.target.value)}
            className={inputClass}
            placeholder="name@yourbusiness.com"
          />
        </Field>
        <Field id="signup-password" label="Password" hint="At least 8 characters.">
          <PasswordInput
            id="signup-password"
            autoComplete="new-password"
            required
            minLength={8}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Create a password"
          />
        </Field>
        <Field id="signup-confirm" label="Confirm password">
          <PasswordInput
            id="signup-confirm"
            autoComplete="new-password"
            required
            minLength={8}
            value={confirm}
            onChange={(e) => setConfirm(e.target.value)}
            placeholder="Repeat your password"
          />
        </Field>
        {error ? <ErrorNote>{error}</ErrorNote> : null}
        <button type="submit" disabled={pending} className={primaryButtonClass}>
          {pending ? "Creating account…" : "Create account"}
        </button>
      </form>

      <GoogleButton clientId={googleClientId} onCredential={onGoogle} text="signup_with" disabled={pending} fullWidth />
    </div>
  );
}
