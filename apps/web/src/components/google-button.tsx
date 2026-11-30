"use client";

import { useEffect, useRef, useState } from "react";

/**
 * Google's own "Sign in with Google" button, rendered by Google's script.
 *
 * Deliberately not a hand-rolled button calling an OAuth URL. Google's
 * branding guidelines require their mark and wording, and their script handles
 * One Tap, the popup, and the ID token callback. We render a container and let
 * it fill it.
 *
 * 🚨 `clientId` arrives as a PROP, never from `process.env` in this file.
 *
 * Next.js inlines `NEXT_PUBLIC_*` into client bundles at BUILD time, while
 * docker-compose.prod.yml supplies env at RUNTIME. A client component reading
 * one would compile to the empty string in production — the button would
 * silently never render, and .env would look perfectly correct. Every existing
 * NEXT_PUBLIC_ read in this repo is in a *server* component, which is why they
 * work. So the server page reads GOOGLE_OAUTH_CLIENT_ID and passes it down.
 *
 * The id is public by design: it ships in the page HTML either way. There is
 * no secret in this flow at all — the ID-token flow has no redirect and never
 * uses Google's client secret.
 */

const GSI_SRC = "https://accounts.google.com/gsi/client";

interface GsiCredentialResponse {
  credential: string;
}

interface GsiIdApi {
  initialize: (config: {
    client_id: string;
    callback: (response: GsiCredentialResponse) => void;
    // Off deliberately — see the comment at the render below.
    auto_select?: boolean;
    cancel_on_tap_outside?: boolean;
  }) => void;
  renderButton: (
    parent: HTMLElement,
    options: {
      type?: "standard" | "icon";
      theme?: "outline" | "filled_blue" | "filled_black";
      size?: "small" | "medium" | "large";
      text?: "signin_with" | "signup_with" | "continue_with" | "signin";
      shape?: "rectangular" | "pill" | "circle" | "square";
      width?: number;
      logo_alignment?: "left" | "center";
    }
  ) => void;
}

// Google's script attaches itself to window. Declared rather than `any`, per
// the no-`any` rule in CLAUDE.md.
declare global {
  interface Window {
    google?: { accounts?: { id?: GsiIdApi } };
  }
}

/** Load Google's script once per page, however many buttons ask for it. */
function loadGsi(): Promise<void> {
  if (typeof window === "undefined") return Promise.resolve();
  if (window.google?.accounts?.id) return Promise.resolve();

  const existing = document.querySelector<HTMLScriptElement>(
    `script[src="${GSI_SRC}"]`
  );
  if (existing) {
    // A second component mounted while the first load is still in flight.
    return new Promise((resolve, reject) => {
      existing.addEventListener("load", () => resolve());
      existing.addEventListener("error", () => reject(new Error("gsi failed")));
    });
  }

  return new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = GSI_SRC;
    script.async = true;
    script.defer = true;
    script.onload = () => resolve();
    script.onerror = () => reject(new Error("gsi failed"));
    document.head.appendChild(script);
  });
}

export function GoogleButton({
  clientId,
  onCredential,
  text = "continue_with",
  disabled = false,
  fullWidth = false,
}: {
  /** From the server component. Empty string means the feature is off. */
  clientId: string;
  /** Receives the raw ID token. Verified server-side, never decoded here. */
  onCredential: (idToken: string) => void | Promise<void>;
  text?: "signin_with" | "signup_with" | "continue_with";
  disabled?: boolean;
  /** Stretch to the container's width (Google caps the button at 400px). */
  fullWidth?: boolean;
}): JSX.Element | null {
  const container = useRef<HTMLDivElement>(null);
  const [failed, setFailed] = useState(false);

  // The callback is held in a ref so that re-renders (every keystroke in the
  // parent form) do not re-initialise Google's script. Without this, the
  // button flickers and remounts as the user types.
  const callback = useRef(onCredential);
  callback.current = onCredential;

  useEffect(() => {
    if (clientId === "") return;
    let cancelled = false;

    void loadGsi()
      .then(() => {
        if (cancelled) return;
        const id = window.google?.accounts?.id;
        if (!id || !container.current) {
          setFailed(true);
          return;
        }
        id.initialize({
          client_id: clientId,
          callback: (response) => {
            void callback.current(response.credential);
          },
          // No automatic sign-in. On the café-owner pages it would hijack a
          // deliberate password login; on the customer enrolment page it would
          // sign up whoever last used that phone at the counter, which on a
          // shared device is the wrong person entirely.
          auto_select: false,
          cancel_on_tap_outside: true,
        });
        id.renderButton(container.current, {
          type: "standard",
          theme: "outline",
          size: "large",
          text,
          shape: "pill",
          logo_alignment: "center",
          // Google only accepts a pixel width, 200–400, so measure the slot.
          ...(fullWidth
            ? { width: Math.max(200, Math.min(400, Math.floor(container.current.offsetWidth))) }
            : {}),
        });
      })
      .catch(() => {
        // Script blocked — a tracker blocker, an offline phone, or an embedded
        // webview where Google refuses to run. Not an error state to shout
        // about: the password form and the manual enrolment form are both
        // right there, which is exactly why neither was removed.
        if (!cancelled) setFailed(true);
      });

    return () => {
      cancelled = true;
    };
  }, [clientId, text, fullWidth]);

  // Nothing rendered at all when the deployment has no client id, so a café
  // never sees a button that cannot work. Development is the exception: local
  // stacks rarely have a client id, and without a stand-in the page layout
  // there cannot be judged. The stand-in is inert and never ships.
  if (clientId === "" && process.env.NODE_ENV !== "production") {
    return (
      <div
        title="Google sign-in is not configured locally; the real button renders here in production."
        className="flex h-11 w-full cursor-not-allowed items-center justify-center gap-2.5 rounded-full border border-[#dadce0] bg-white text-sm font-medium text-[#3c4043]"
      >
        <svg viewBox="0 0 48 48" className="h-[18px] w-[18px]" aria-hidden>
          <path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9.1 3.6l6.8-6.8C35.8 2.4 30.3 0 24 0 14.6 0 6.6 5.4 2.7 13.3l7.9 6.2C12.5 13.7 17.8 9.5 24 9.5z" />
          <path fill="#4285F4" d="M46.1 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.4c-.5 2.9-2.2 5.3-4.6 6.9l7.4 5.7c4.3-4 6.9-9.9 6.9-17.1z" />
          <path fill="#FBBC05" d="M10.5 28.5c-.5-1.4-.8-2.9-.8-4.5s.3-3.1.8-4.5l-7.9-6.2C1 16.6 0 20.2 0 24s1 7.4 2.7 10.7l7.8-6.2z" />
          <path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.8-5.8l-7.4-5.7c-2.1 1.4-4.8 2.3-8.4 2.3-6.2 0-11.5-4.2-13.4-9.9l-7.9 6.2C6.6 42.6 14.6 48 24 48z" />
        </svg>
        Continue with Google
      </div>
    );
  }
  if (clientId === "" || failed) return null;

  return (
    <div
      ref={container}
      // Google renders an iframe-backed button; pointer-events is the only
      // reliable way to disable it while a request is in flight.
      className={`flex justify-center ${disabled ? "pointer-events-none opacity-50" : ""}`}
    />
  );
}
