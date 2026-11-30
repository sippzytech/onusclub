"use client";

import { useState, type FormEvent } from "react";
import { BUSINESS_TYPES, type BusinessType } from "@onusclub/shared";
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

/** A verified Google identity, held until step 2 supplies the business. */
interface GoogleIdentity {
  idToken: string;
  email: string;
  name: string | null;
}

export function SignupForm({ googleClientId }: { googleClientId: string }): JSX.Element {
  // Two steps: how they will sign in (email + password, or Google), then
  // who they are and what the business is. Nothing is created until step 2,
  // so an abandoned step 1 leaves no half-made account behind.
  const [step, setStep] = useState<1 | 2>(1);
  const [ownerEmail, setOwnerEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [google, setGoogle] = useState<GoogleIdentity | null>(null);
  const [ownerName, setOwnerName] = useState("");
  const [businessName, setBusinessName] = useState("");
  const [businessType, setBusinessType] = useState<BusinessType | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function onContinue(e: FormEvent<HTMLFormElement>): void {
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
    setStep(2);
  }

  /**
   * Google on step 1. An existing account is just a login. Otherwise the api
   * answers needs_business_name with the verified name and email, and step 2
   * collects the business; the same token is sent again to create it. Name
   * and email for a Google account always come from the token, never from
   * this form.
   */
  async function onGoogle(idToken: string): Promise<void> {
    setError(null);
    setPending(true);
    const res = await fetch("/api/auth/google", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ idToken }),
    });
    setPending(false);
    if (!res.ok) {
      const body = (await res.json().catch(() => ({}))) as { error?: string };
      setError(body.error ?? "could not sign up with Google");
      return;
    }
    const data = (await res.json()) as { status: string; email?: string; name?: string | null };
    if (data.status !== "needs_business_name") {
      // Already had an account — signing up is just signing in, so this one
      // does NOT go to setup. They have been here before.
      window.location.href = "/dashboard";
      return;
    }
    setGoogle({ idToken, email: data.email ?? "", name: data.name ?? null });
    setOwnerName(data.name ?? "");
    setStep(2);
  }

  async function onCreate(e: FormEvent<HTMLFormElement>): Promise<void> {
    e.preventDefault();
    setError(null);
    if (!google && ownerName.trim() === "") {
      setError("Please add your name.");
      return;
    }
    if (businessName.trim() === "") {
      setError("Please add your business name.");
      return;
    }
    if (!businessType) {
      setError("Please pick the type of business.");
      return;
    }
    setPending(true);
    const res = google
      ? await fetch("/api/auth/google", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ idToken: google.idToken, businessName: businessName.trim(), businessType }),
        })
      : await fetch("/api/signup", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            businessName: businessName.trim(),
            businessType,
            ownerEmail,
            password,
            ownerName: ownerName.trim(),
          }),
        });
    if (!res.ok) {
      const body = (await res.json().catch(() => ({}))) as { error?: string };
      // For Google the likeliest cause is the token expiring while they
      // typed; saying so beats a bare "could not create account".
      setError(body.error ?? (google ? "could not create account — try Google again" : "could not create account"));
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
        Step {step} of 2 · {step === 1 ? "Your login" : "About you"}
      </p>
    </div>
  );

  // htmlFor/id on every field: without the association a screen reader reads
  // unlabelled boxes, and the e2e signup test finds each field by its label.
  if (step === 1) {
    return (
      <div className="space-y-4">
        {progress}
        {/* The form comes first and Google sits under the primary button, with
            no "or" divider: most owners fill the form, and a Google button on
            top read as a competing choice. The password form stays complete —
            Google will not run in an embedded webview, and not every owner
            wants a Google account on their business. */}
        <form onSubmit={onContinue} className="space-y-4">
          <Field id="signup-email" label="Your email">
            <input
              id="signup-email"
              autoComplete="email"
              required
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
          <button type="submit" className={primaryButtonClass}>
            Continue
          </button>
        </form>

        <GoogleButton clientId={googleClientId} onCredential={onGoogle} text="signup_with" disabled={pending} fullWidth />
      </div>
    );
  }

  return (
    <form onSubmit={onCreate} className="space-y-5" noValidate>
      {progress}
      <div>
        <h2 className="text-[20px] font-bold tracking-tight text-brand-green">Tell us about yourself</h2>
        <div className="mt-1 flex items-center justify-between gap-3 text-sm text-brand-olive">
          <span className="min-w-0 truncate">Signing up as {google ? google.email : ownerEmail}</span>
          {google ? null : (
            <button
              type="button"
              onClick={() => {
                setStep(1);
                setError(null);
              }}
              className="shrink-0 text-xs font-semibold text-brand-gold hover:text-brand-green"
            >
              Change
            </button>
          )}
        </div>
      </div>

      {google ? (
        // A Google account's name comes from the verified token, so it is
        // shown, not edited: the api would ignore an edit anyway.
        <div className="rounded-xl bg-brand-cream/70 px-4 py-3 text-sm">
          <span className="text-xs text-brand-olive">Your name</span>
          <span className="block font-semibold text-brand-green">{google.name ?? google.email}</span>
        </div>
      ) : (
        <Field id="signup-name" label="Your name">
          <input
            id="signup-name"
            autoComplete="name"
            required
            autoFocus
            value={ownerName}
            onChange={(e) => setOwnerName(e.target.value)}
            className={inputClass}
            placeholder="e.g. Emma de Vries"
          />
        </Field>
      )}

      <Field id="signup-business" label="Business name" hint="Shown on your customers’ loyalty card.">
        <input
          id="signup-business"
          autoComplete="organization"
          required
          autoFocus={!!google}
          value={businessName}
          onChange={(e) => setBusinessName(e.target.value)}
          className={inputClass}
          placeholder="e.g. Café Bloom"
        />
      </Field>

      <fieldset>
        <legend className="mb-2 text-sm font-semibold text-brand-green">Type of business</legend>
        <div className="flex flex-wrap gap-2">
          {BUSINESS_TYPES.map((t) => {
            const on = businessType === t.id;
            return (
              <button
                key={t.id}
                type="button"
                aria-pressed={on}
                onClick={() => {
                  setBusinessType(t.id);
                  setError(null);
                }}
                className={`rounded-full border px-3.5 py-2 text-sm font-medium transition-colors ${
                  on
                    ? "border-brand-green bg-brand-green text-white"
                    : "border-brand-green/15 bg-white text-brand-green hover:border-brand-gold"
                }`}
              >
                {t.label}
              </button>
            );
          })}
        </div>
      </fieldset>

      {error ? <ErrorNote>{error}</ErrorNote> : null}
      <button type="submit" disabled={pending} className={primaryButtonClass}>
        {pending ? "Creating account…" : "Create account"}
      </button>
    </form>
  );
}
