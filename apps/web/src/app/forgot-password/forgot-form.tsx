"use client";

import { useState, type FormEvent } from "react";
import { ErrorNote, Field, inputClass, primaryButtonClass } from "@/components/auth/auth-ui";

interface ForgotResponse {
  ok?: boolean;
  error?: string;
  devResetLink?: string;
}

export function ForgotPasswordForm(): JSX.Element {
  const [email, setEmail] = useState("");
  const [pending, setPending] = useState(false);
  const [result, setResult] = useState<ForgotResponse | null>(null);

  async function onSubmit(e: FormEvent<HTMLFormElement>): Promise<void> {
    e.preventDefault();
    setPending(true);
    setResult(null);
    const res = await fetch("/api/forgot-password", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ email }),
    });
    const data = (await res.json()) as ForgotResponse;
    setResult(data);
    setPending(false);
  }

  if (result?.ok) {
    return (
      <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-4 text-sm text-emerald-900">
        <p className="font-semibold">Check your email.</p>
        <p className="mt-1">
          If an account exists for this address, a password reset link is on its way.
          The link expires in an hour.
        </p>
        {result.devResetLink ? (
          <p className="mt-3 text-xs text-emerald-800">
            Dev shortcut:{" "}
            <a className="break-all underline" href={result.devResetLink}>
              {result.devResetLink}
            </a>
          </p>
        ) : null}
      </div>
    );
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4">
      <Field id="forgot-email" label="Email">
        <input
          id="forgot-email"
          required
          type="email"
          autoComplete="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          className={inputClass}
          placeholder="name@yourbusiness.com"
        />
      </Field>
      {result?.error ? <ErrorNote>{result.error}</ErrorNote> : null}
      <button type="submit" disabled={pending} className={primaryButtonClass}>
        {pending ? "Sending…" : "Send reset link"}
      </button>
    </form>
  );
}
