"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { BUSINESS_TYPES, type BusinessType } from "@onusclub/shared";
import { inputClass as authInputClass, primaryButtonClass } from "@/components/auth/auth-ui";
import { LivePreview } from "./live-preview";
import { BrandImageUpload } from "./brand-image-upload";

// Setup's first screen: who the owner is and what the business is. Saving it
// names the café and creates its public signup link (PUT /v1/me/business),
// and setup then moves on by itself because the step is derived from state.

// Same field and button styles as the signed-out pages, which an owner has
// just come from.
const inputClass = `mt-1.5 ${authInputClass}`;

export function BusinessProfileForm({
  initialBusinessName,
  initialBusinessType,
  ownerName,
  askOwnerName,
  initialLogoUrl,
  initialBannerUrl,
}: {
  initialBusinessName: string;
  initialBusinessType: BusinessType | null;
  ownerName: string | null;
  /** False for Google accounts, whose name comes from Google. */
  askOwnerName: boolean;
  initialLogoUrl: string | null;
  initialBannerUrl: string | null;
}): JSX.Element {
  const router = useRouter();
  const [name, setName] = useState(ownerName ?? "");
  const [businessName, setBusinessName] = useState(initialBusinessName);
  const [businessType, setBusinessType] = useState<BusinessType | null>(initialBusinessType);
  const [logoUrl, setLogoUrl] = useState<string | null>(initialLogoUrl);
  const [bannerUrl, setBannerUrl] = useState<string | null>(initialBannerUrl);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(e: FormEvent<HTMLFormElement>): Promise<void> {
    e.preventDefault();
    setError(null);
    if (askOwnerName && name.trim() === "") {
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
    const res = await fetch("/api/me/business", {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        businessName: businessName.trim(),
        businessType,
        ...(askOwnerName ? { ownerName: name.trim() } : {}),
      }),
    });
    if (!res.ok) {
      const body = (await res.json().catch(() => ({}))) as { error?: string };
      setError(body.error ?? "We couldn’t save that. Please try again.");
      setPending(false);
      return;
    }
    // Back to /dashboard/setup with no ?step=: the next unfinished step.
    router.push("/dashboard/setup");
    router.refresh();
  }

  return (
    <div className="grid gap-8 lg:grid-cols-[1fr_340px] lg:items-start">
    <form onSubmit={onSubmit} className="space-y-5" noValidate>
      {askOwnerName ? (
        <div>
          <label htmlFor="setup-owner-name" className="block text-sm font-semibold text-brand-green">
            Your name
          </label>
          <input
            id="setup-owner-name"
            autoComplete="name"
            required
            autoFocus
            value={name}
            onChange={(e) => setName(e.target.value)}
            className={inputClass}
            placeholder="e.g. Emma de Vries"
          />
        </div>
      ) : null}

      <div>
        <label htmlFor="setup-business-name" className="block text-sm font-semibold text-brand-green">
          Business name
        </label>
        <input
          id="setup-business-name"
          autoComplete="organization"
          required
          autoFocus={!askOwnerName}
          value={businessName}
          onChange={(e) => setBusinessName(e.target.value)}
          className={inputClass}
          placeholder="e.g. Café Bloom"
        />
        <p className="mt-1 text-xs text-brand-olive">Shown on your customers’ loyalty card.</p>
      </div>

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

      <div className="grid gap-4">
        <BrandImageUpload
          kind="logo"
          label="Logo"
          hint="Square PNG or JPG. Shown top-left on every card, next to your name."
          initialUrl={initialLogoUrl}
          onChange={setLogoUrl}
        />
        <BrandImageUpload
          kind="banner"
          label="Banner"
          hint="A wide photo of your place or product. Shown behind the stamps."
          initialUrl={initialBannerUrl}
          onChange={setBannerUrl}
        />
      </div>

      {/* Set apart from the chips above by a rule and full width, so the way
          forward cannot be mistaken for one more option to pick. */}
      <div className="space-y-3 border-t border-brand-green/10 pt-6">
        {error ? (
          <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
            {error}
          </div>
        ) : null}
        <button type="submit" disabled={pending} className={primaryButtonClass}>
          {pending ? "Saving…" : "Save and continue →"}
        </button>
      </div>
    </form>
    {/* The card updates as they type, and takes the matching template's
        colours when a type is picked. Below the form on a phone. */}
    <div className="lg:sticky lg:top-6">
      <LivePreview
        businessName={businessName}
        programName="Loyalty card"
        rewardText="Your reward"
        target={6}
        businessType={businessType}
        logoUrl={logoUrl}
        bannerUrl={bannerUrl}
      />
    </div>
    </div>
  );
}
