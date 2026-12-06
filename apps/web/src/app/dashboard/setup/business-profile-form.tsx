"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import {
  BUSINESS_TYPES,
  CARD_COLOR_SWATCHES,
  CARD_TEMPLATES,
  STAMP_ICON_IDS,
  STAMP_ICON_LABELS,
  cardStyleDesign,
  renderStampIcon,
  type BusinessType,
  type StampChoice,
  type StampIconId,
} from "@onusclub/shared";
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
  initialCardColor,
  initialStampIcon,
  initialStampImageUrl,
  mode = "setup",
}: {
  initialBusinessName: string;
  initialBusinessType: BusinessType | null;
  ownerName: string | null;
  /** False for Google accounts, whose name comes from Google. */
  askOwnerName: boolean;
  initialLogoUrl: string | null;
  initialBannerUrl: string | null;
  /** Saved from an earlier visit, or null the first time. */
  initialCardColor: string | null;
  initialStampIcon: StampChoice | null;
  /** The café's uploaded stamp image, if any. */
  initialStampImageUrl: string | null;
  /**
   * "edit" is the Card page: the same form, but saving stays on the page with
   * a "Saved" note instead of moving on to the next setup step.
   */
  mode?: "setup" | "edit";
}): JSX.Element {
  const router = useRouter();
  const [name, setName] = useState(ownerName ?? "");
  const [businessName, setBusinessName] = useState(initialBusinessName);
  const [businessType, setBusinessType] = useState<BusinessType | null>(initialBusinessType);
  const [logoUrl, setLogoUrl] = useState<string | null>(initialLogoUrl);
  const [bannerUrl, setBannerUrl] = useState<string | null>(initialBannerUrl);
  const [cardColor, setCardColor] = useState<string>(initialCardColor ?? CARD_COLOR_SWATCHES[0].hex);
  // The icon shown when "Choose an icon" is on. Kept while the owner tries the
  // upload option, so switching back does not lose their pick.
  const [stampIcon, setStampIcon] = useState<StampIconId>(
    initialStampIcon && initialStampIcon !== "custom" ? initialStampIcon : "star"
  );
  const [stampMode, setStampMode] = useState<"icon" | "upload">(
    initialStampIcon === "custom" ? "upload" : "icon"
  );
  const [stampImageUrl, setStampImageUrl] = useState<string | null>(initialStampImageUrl);
  // What gets saved and drawn: the uploaded image only once there is one.
  const stampChoice: StampChoice = stampMode === "upload" && stampImageUrl ? "custom" : stampIcon;
  // Until the owner picks an icon themselves, picking a business type offers
  // that trade's icon (scissors for a barber, a cup for a café).
  const [iconTouched, setIconTouched] = useState(initialStampIcon !== null);
  const isSwatch = CARD_COLOR_SWATCHES.some((c) => c.hex.toLowerCase() === cardColor.toLowerCase());
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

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
    if (stampMode === "upload" && !stampImageUrl) {
      setError("Please upload your stamp image, or choose an icon instead.");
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
        cardColor,
        stampIcon: stampChoice,
      }),
    });
    if (!res.ok) {
      const body = (await res.json().catch(() => ({}))) as { error?: string };
      setError(body.error ?? "We couldn’t save that. Please try again.");
      setPending(false);
      return;
    }
    if (mode === "edit") {
      setPending(false);
      setSaved(true);
      router.refresh();
      return;
    }
    // Back to /dashboard/setup with no ?step=: the next unfinished step.
    router.push("/dashboard/setup");
    router.refresh();
  }

  return (
    <div className="grid grid-cols-1 gap-8 lg:grid-cols-[1fr_340px] lg:items-start [&>*]:min-w-0">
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
                  if (!iconTouched) {
                    const icon = CARD_TEMPLATES.find((tpl) => tpl.id === t.id)?.design.stampIcon;
                    if (icon) setStampIcon(icon);
                  }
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

      <fieldset>
        <legend className="mb-2 text-sm font-semibold text-brand-green">Card colour</legend>
        <div className="flex flex-wrap items-center gap-3">
          {CARD_COLOR_SWATCHES.map((c) => {
            const on = c.hex.toLowerCase() === cardColor.toLowerCase();
            return (
              <button
                key={c.id}
                type="button"
                title={c.label}
                aria-label={c.label}
                aria-pressed={on}
                onClick={() => setCardColor(c.hex)}
                className={`grid h-10 w-10 place-items-center rounded-full ring-offset-2 transition ${
                  on ? "ring-2 ring-brand-green" : "ring-1 ring-brand-green/10 hover:ring-brand-gold"
                }`}
                style={{ backgroundColor: c.hex }}
              >
                {on ? <span className="text-sm font-bold text-white">✓</span> : null}
              </button>
            );
          })}
          {/* Any other colour: a rainbow circle over the browser's own colour
              picker. Once used, it fills with the colour picked. */}
          <label
            title="Pick any colour"
            className={`relative grid h-10 w-10 cursor-pointer place-items-center rounded-full ring-offset-2 transition ${
              !isSwatch ? "ring-2 ring-brand-green" : "ring-1 ring-brand-green/10 hover:ring-brand-gold"
            }`}
            style={{
              background: !isSwatch
                ? cardColor
                : "conic-gradient(#ef4444, #f59e0b, #eab308, #22c55e, #06b6d4, #3b82f6, #a855f7, #ec4899, #ef4444)",
            }}
          >
            <span className="sr-only">Pick any colour</span>
            {!isSwatch ? (
              <span className={`text-sm font-bold ${cardStyleDesign(cardColor, stampChoice).foregroundColor === "#FFFFFF" ? "text-white" : "text-brand-green"}`}>
                ✓
              </span>
            ) : null}
            <input
              type="color"
              value={cardColor}
              onChange={(e) => setCardColor(e.target.value)}
              className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
            />
          </label>
        </div>
      </fieldset>

      <fieldset>
        <legend className="mb-2 text-sm font-semibold text-brand-green">Stamp</legend>
        <div role="radiogroup" aria-label="Stamp" className="mb-3 inline-flex rounded-full bg-brand-cream p-1">
          {(
            [
              ["icon", "Choose an icon"],
              ["upload", "Upload your own"],
            ] as const
          ).map(([mode, text]) => (
            <button
              key={mode}
              type="button"
              role="radio"
              aria-checked={stampMode === mode}
              onClick={() => {
                setStampMode(mode);
                setError(null);
              }}
              className={`rounded-full px-4 py-2 text-sm font-semibold transition-colors ${
                stampMode === mode ? "bg-brand-green text-white" : "text-brand-olive hover:text-brand-green"
              }`}
            >
              {text}
            </button>
          ))}
        </div>
        {stampMode === "upload" ? (
          <BrandImageUpload
            kind="stamp"
            label=""
            hint="A square PNG with a see-through background works best, like your logo mark or a coffee bean. Stamps still to collect show it faded."
            initialUrl={stampImageUrl}
            onChange={setStampImageUrl}
          />
        ) : (
        <div className="flex flex-wrap gap-2">
          {STAMP_ICON_IDS.map((id) => {
            const on = stampIcon === id;
            return (
              <button
                key={id}
                type="button"
                title={STAMP_ICON_LABELS[id]}
                aria-label={STAMP_ICON_LABELS[id]}
                aria-pressed={on}
                onClick={() => {
                  setStampIcon(id);
                  setIconTouched(true);
                }}
                className={`grid h-11 w-11 place-items-center rounded-full border transition-colors ${
                  on
                    ? "border-brand-green bg-brand-green"
                    : "border-brand-green/15 bg-white hover:border-brand-gold"
                }`}
                dangerouslySetInnerHTML={{ __html: renderStampIcon(id, on ? "#FFFFFF" : "#14271C", 20) }}
              />
            );
          })}
        </div>
        )}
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
          {pending ? "Saving…" : mode === "edit" ? "Save changes" : "Save and continue →"}
        </button>
        {saved ? (
          <p className="text-center text-sm font-semibold text-[#2f6b4c]">
            ✓ Saved. Customers’ cards show it at their next stamp.
          </p>
        ) : null}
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
        design={{ ...cardStyleDesign(cardColor, stampChoice), stampIcon }}
        stampImageUrl={stampImageUrl}
      />
    </div>
    </div>
  );
}
