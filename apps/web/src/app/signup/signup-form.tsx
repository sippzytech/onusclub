"use client";

import { useState, type FormEvent } from "react";
import { GoogleButton } from "@/components/google-button";
import { ErrorNote, Field, PasswordInput, inputClass, primaryButtonClass } from "@/components/auth/auth-ui";

interface SignupResponse {
  ok?: boolean;
  error?: string;
}

/**
 * The verified identity Google gave us, held while the owner types the one
 * thing Google cannot tell us: what their café is called.
 *
 * The token is kept so the second request can be verified again server-side.
 * We never trust `email` or `name` from this object on the way back — the api
 * re-reads them from the token it verifies.
 */
interface PendingGoogle {
  idToken: string;
  email: string;
  name: string | null;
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
  const [businessName, setBusinessName] = useState("");
  const [ownerEmail, setOwnerEmail] = useState("");
  const [ownerName, setOwnerName] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [google, setGoogle] = useState<PendingGoogle | null>(null);

  /**
   * First Google call. Two outcomes:
   *  - the address already has an account → signed in, straight to dashboard
   *  - no account → we are handed the verified identity and ask for the café
   *    name, because Google gives us a person, not a business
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
    const data = (await res.json()) as {
      status: string;
      email?: string;
      name?: string | null;
    };
    if (data.status === "needs_business_name") {
      setGoogle({
        idToken,
        email: data.email ?? "",
        name: data.name ?? null,
      });
      return;
    }
    // Already had an account — signing up is just signing in, so this one
    // does NOT go to setup. They have been here before.
    window.location.href = "/dashboard";
  }

  /** Second Google call: same token, plus the business name. */
  async function onGoogleCreate(e: FormEvent<HTMLFormElement>): Promise<void> {
    e.preventDefault();
    if (!google) return;
    setError(null);
    setPending(true);
    const res = await fetch("/api/auth/google", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ idToken: google.idToken, businessName }),
    });
    if (!res.ok) {
      const body = (await res.json().catch(() => ({}))) as { error?: string };
      // Most likely cause: the Google token expired while they were typing.
      // Saying so beats a bare "could not create account".
      setError(body.error ?? "could not create account — try Google again");
      setPending(false);
      return;
    }
    window.location.href = SETUP_PATH;
  }

  async function onSubmit(e: FormEvent<HTMLFormElement>): Promise<void> {
    e.preventDefault();
    setError(null);
    if (ownerName.trim() === "") {
      setError("Please add your name.");
      return;
    }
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
        businessName,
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

  // Google identified the person but not the business, so this collapses the
  // five-field form down to the single thing still missing. The password
  // fields are gone, not disabled: this account will have password_hash NULL
  // and sign in with Google. (Forgot-password can add one later if they want
  // both doors.)
  if (google) {
    return (
      <form onSubmit={onGoogleCreate} className="space-y-4">
        <div className="rounded-xl border border-brand-green/10 bg-brand-cream/60 px-4 py-3 text-sm">
          <p className="text-xs text-brand-olive">Signing up as</p>
          <p className="font-semibold text-brand-green">{google.email}</p>
          {google.name ? <p className="text-brand-olive">{google.name}</p> : null}
        </div>
        <Field id="google-business" label="What’s your business called?" hint="Your customers see this on their loyalty card.">
          <input
            id="google-business"
            autoComplete="organization"
            required
            autoFocus
            value={businessName}
            onChange={(e) => setBusinessName(e.target.value)}
            className={inputClass}
            placeholder="e.g. Café Bloom"
          />
        </Field>
        {error ? <ErrorNote>{error}</ErrorNote> : null}
        <button type="submit" disabled={pending} className={primaryButtonClass}>
          {pending ? "Creating account…" : "Create account"}
        </button>
        <button
          type="button"
          onClick={() => {
            setGoogle(null);
            setError(null);
          }}
          className="w-full text-sm text-brand-olive underline-offset-4 hover:text-brand-green hover:underline"
        >
          Use a password instead
        </button>
      </form>
    );
  }

  // htmlFor/id on every field: without the association a screen reader reads
  // unlabelled boxes, and the e2e signup test finds each field by its label.
  return (
    <div className="space-y-4">
      {/* The form comes first and Google sits under the primary button, with
          no "or" divider: most owners fill the form, and a Google button on
          top read as a competing choice. The password form stays complete —
          Google will not run in an embedded webview, and not every owner
          wants a Google account on their business. */}
      <form onSubmit={onSubmit} className="space-y-4">
        <Field id="signup-business" label="Business name" hint="Shown on your customers’ loyalty card.">
          <input
            id="signup-business"
            autoComplete="organization"
            required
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
        <button type="submit" disabled={pending} className={primaryButtonClass}>
          {pending ? "Creating account…" : "Create account"}
        </button>
      </form>

      <GoogleButton clientId={googleClientId} onCredential={onGoogle} text="signup_with" disabled={pending} fullWidth />
    </div>
  );
}
