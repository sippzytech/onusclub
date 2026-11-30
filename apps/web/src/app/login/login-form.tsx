"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { GoogleButton } from "@/components/google-button";
import { ErrorNote, Field, PasswordInput, inputClass, primaryButtonClass } from "@/components/auth/auth-ui";

export function LoginForm({ googleClientId }: { googleClientId: string }): JSX.Element {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [noGoogleAccount, setNoGoogleAccount] = useState(false);

  async function onGoogle(idToken: string): Promise<void> {
    setError(null);
    setNoGoogleAccount(false);
    setPending(true);
    const res = await fetch("/api/auth/google", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ idToken }),
    });
    if (!res.ok) {
      const body = (await res.json().catch(() => ({}))) as { error?: string };
      setError(body.error ?? "Google sign-in didn’t work. Please try again.");
      setPending(false);
      return;
    }
    const data = (await res.json()) as { status: string };
    // On the LOGIN page, "no account yet" is not an error — it is a signpost.
    // The same response on /signup reveals the business-name field instead.
    if (data.status === "needs_business_name") {
      setNoGoogleAccount(true);
      setPending(false);
      return;
    }
    window.location.href = "/dashboard";
  }

  async function onSubmit(e: FormEvent<HTMLFormElement>): Promise<void> {
    e.preventDefault();
    setError(null);
    setPending(true);
    const res = await fetch("/api/login", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ email, password }),
    });
    if (!res.ok) {
      const body = (await res.json().catch(() => ({}))) as { error?: string };
      setError(body.error ?? "That email and password don’t match.");
      setPending(false);
      return;
    }
    window.location.href = "/dashboard";
  }

  return (
    <div className="space-y-4">
      {noGoogleAccount ? (
        <div className="rounded-xl border border-brand-gold/40 bg-brand-gold/10 px-4 py-3 text-sm text-brand-green">
          No OnUsClub account uses that Google address yet.{" "}
          <Link href="/signup" className="font-semibold underline underline-offset-4">
            Create one
          </Link>
          .
        </div>
      ) : null}

      {/* The form comes first: most owners sign in with email and password,
          and a Google button above it, split by an "or" divider, read as two
          competing choices. Google sits directly under the primary button
          instead. Both stay: Google will not run in embedded webviews, and an
          owner locked out of Google still has to be able to get in. */}
      <form onSubmit={onSubmit} className="space-y-4">
        {/* htmlFor/id on both: the e2e helpers and screen readers find these
            fields by their labels. */}
        <Field id="login-email" label="Email">
          <input
            id="login-email"
            name="email"
            autoComplete="email"
            required
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className={inputClass}
            placeholder="name@yourbusiness.com"
          />
        </Field>
        <Field
          id="login-password"
          label="Password"
          action={
            <Link href="/forgot-password" className="text-xs font-semibold text-brand-gold hover:text-brand-green">
              Forgot password?
            </Link>
          }
        >
          <PasswordInput
            id="login-password"
            name="password"
            autoComplete="current-password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Your password"
          />
        </Field>
        {error ? <ErrorNote>{error}</ErrorNote> : null}
        <button type="submit" disabled={pending} className={primaryButtonClass}>
          {pending ? "Signing in…" : "Sign in"}
        </button>
      </form>

      <GoogleButton clientId={googleClientId} onCredential={onGoogle} text="continue_with" disabled={pending} fullWidth />
    </div>
  );
}
