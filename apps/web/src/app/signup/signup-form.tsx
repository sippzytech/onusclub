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
  // Signup creates the login and nothing else. Who the owner is and what the
  // business is are setup's first screen (/dashboard/setup), which every
  // dashboard page sends an unnamed café to.
  const [ownerEmail, setOwnerEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  /**
   * Google: an existing account is just a login. Otherwise the api answers
   * needs_business_name and we resend the same token with createAccount, so
   * the café is created now and named in setup, exactly like a password
   * signup. Name and email come only from the verified token.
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
      setError(body.error ?? "Google sign-up didn’t work. Please try again.");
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
      body: JSON.stringify({ idToken, createAccount: true }),
    });
    if (!created.ok) {
      const body = (await created.json().catch(() => ({}))) as { error?: string };
      setError(body.error ?? "Something went wrong. Please try Google again.");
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
      body: JSON.stringify({ ownerEmail, password }),
    });
    if (!res.ok) {
      const body = (await res.json().catch(() => ({}))) as { error?: string };
      setError(body.error ?? "We couldn’t create your account. Please try again.");
      setPending(false);
      return;
    }
    window.location.href = SETUP_PATH;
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
        <Field id="signup-password" label="Password">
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
