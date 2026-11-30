"use client";

import { useState, type FormEvent } from "react";
import { ErrorNote, Field, PasswordInput, primaryButtonClass } from "@/components/auth/auth-ui";

export function ResetPasswordForm({ token }: { token: string }): JSX.Element {
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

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
    const res = await fetch("/api/reset-password", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ token, password }),
    });
    if (!res.ok) {
      const body = (await res.json().catch(() => ({}))) as { error?: string };
      setError(body.error ?? "could not reset password");
      setPending(false);
      return;
    }
    // Cookie is set by the server route; auto-login + dashboard.
    window.location.href = "/dashboard";
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4">
      <Field id="reset-password" label="New password" hint="At least 8 characters.">
        <PasswordInput
          id="reset-password"
          required
          minLength={8}
          autoComplete="new-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
      </Field>
      <Field id="reset-confirm" label="Confirm new password">
        <PasswordInput
          id="reset-confirm"
          required
          minLength={8}
          autoComplete="new-password"
          value={confirm}
          onChange={(e) => setConfirm(e.target.value)}
        />
      </Field>
      {error ? <ErrorNote>{error}</ErrorNote> : null}
      <button type="submit" disabled={pending} className={primaryButtonClass}>
        {pending ? "Saving…" : "Save password"}
      </button>
    </form>
  );
}
