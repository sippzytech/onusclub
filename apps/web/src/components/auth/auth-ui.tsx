"use client";

import { useState, type InputHTMLAttributes, type ReactNode } from "react";

// Shared pieces for the sign-in, sign-up and password pages, styled to match
// onusclub.com: rounded fields on white, a dark-green primary button, gold
// focus ring.

export const inputClass =
  "block h-12 w-full rounded-xl border border-brand-green/15 bg-white px-4 text-[15px] text-brand-green placeholder:text-brand-olive/60 transition focus:border-brand-gold focus:outline-none focus:ring-4 focus:ring-brand-gold/15";

export const primaryButtonClass =
  "flex h-12 w-full items-center justify-center rounded-full bg-brand-green px-6 text-[15px] font-semibold text-white transition-colors hover:bg-brand-green-deep disabled:opacity-50";

export function Field({
  id,
  label,
  hint,
  action,
  children,
}: {
  id: string;
  label: string;
  hint?: string;
  /** Right-aligned element on the label row, e.g. "Forgot password?". */
  action?: ReactNode;
  children: ReactNode;
}): JSX.Element {
  return (
    <div>
      <div className="mb-1.5 flex items-baseline justify-between gap-3">
        <label htmlFor={id} className="text-sm font-semibold text-brand-green">
          {label}
        </label>
        {action}
      </div>
      {children}
      {hint ? <p className="mt-1.5 text-xs text-brand-olive">{hint}</p> : null}
    </div>
  );
}

/**
 * Password input with a show/hide toggle.
 *
 * ⚠️ The toggle's accessible name is "Show"/"Hide", never "Show password":
 * the e2e helpers find the field with getByLabel("Password"), which matches
 * substrings, and a second match would make every login test fail on
 * Playwright's strict mode.
 */
export function PasswordInput(props: InputHTMLAttributes<HTMLInputElement>): JSX.Element {
  const [visible, setVisible] = useState(false);
  return (
    <div className="relative">
      <input {...props} type={visible ? "text" : "password"} className={`${inputClass} pr-16`} />
      <button
        type="button"
        onClick={() => setVisible((v) => !v)}
        aria-pressed={visible}
        className="absolute right-2 top-1/2 -translate-y-1/2 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-brand-olive hover:bg-brand-cream hover:text-brand-green"
      >
        {visible ? "Hide" : "Show"}
      </button>
    </div>
  );
}

export function ErrorNote({ children }: { children: ReactNode }): JSX.Element {
  return (
    <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
      {children}
    </div>
  );
}
