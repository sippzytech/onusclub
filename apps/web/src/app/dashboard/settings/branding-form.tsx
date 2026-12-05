"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import type { MerchantBranding } from "@onusclub/shared";
import { BrandImageUpload } from "../setup/brand-image-upload";

/**
 * Logo and brand colour.
 *
 * The file is read in the browser and sent as base64 — the api has no
 * multipart handling, and one upload endpoint does not justify adding it. Same
 * call as the CSV importer.
 *
 * Size and type are checked here too, not because the server trusts the
 * browser (it inspects the file's own header) but because a café on a café
 * wifi should not upload four megabytes to be told no.
 */
export function BrandingForm({ initial }: { initial: MerchantBranding }): JSX.Element {
  const router = useRouter();
  const [logoUrl, setLogoUrl] = useState<string | null>(initial.logoUrl);
  const [brandColor, setBrandColor] = useState<string>(initial.brandColor ?? "#14271C");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  async function patch(body: Record<string, unknown>): Promise<void> {
    setBusy(true);
    setError(null);
    setSaved(false);
    try {
      const res = await fetch("/api/me/branding", {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = (await res.json()) as { branding?: MerchantBranding; error?: string };
      if (!res.ok || !data.branding) {
        setError(data.error ?? "Could not save.");
        return;
      }
      setLogoUrl(data.branding.logoUrl);
      setBrandColor(data.branding.brandColor ?? "#14271C");
      setSaved(true);
      // Wallet passes and the card preview both read this.
      router.refresh();
    } catch {
      setError("Could not reach the server.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* Same boxes as setup step 1: pick, crop (square logo, 16:9 banner),
          and it saves at once. */}
      <BrandImageUpload
        kind="logo"
        label="Your logo"
        hint="Square PNG or JPG. Shown top-left on every card, next to your name. Until you add one, cards show the OnUsClub badge."
        initialUrl={logoUrl}
        onChange={(u) => {
          setLogoUrl(u);
          router.refresh();
        }}
      />
      <BrandImageUpload
        kind="banner"
        label="Banner"
        hint="A wide photo of your place or product. Shown behind the stamps."
        initialUrl={initial.bannerUrl}
        onChange={() => router.refresh()}
      />

      <div>
        <h3 className="text-sm font-medium text-brand-green">Brand colour</h3>
        <p className="text-xs text-brand-olive mt-1">
          Used as the background on cards and passes. A design saved in the card builder
          overrides this for that program.
        </p>
        <div className="flex items-center gap-3 mt-3">
          <input
            type="color"
            value={brandColor}
            onChange={(e) => setBrandColor(e.target.value)}
            className="w-12 h-10 rounded border border-brand-green/20 bg-white cursor-pointer"
          />
          <input
            type="text"
            value={brandColor}
            onChange={(e) => setBrandColor(e.target.value)}
            className="w-32 rounded-lg border border-brand-green/20 px-3 py-2 text-sm text-brand-green font-mono"
          />
          <button
            type="button"
            disabled={busy}
            onClick={() => patch({ brandColor })}
            className="px-4 py-2 rounded-full bg-brand-green text-brand-cream text-sm disabled:opacity-50"
          >
            {busy ? "Saving…" : "Save colour"}
          </button>
        </div>
      </div>

      {error && (
        <p role="alert" className="text-sm text-red-700">
          {error}
        </p>
      )}
      {saved && !error && <p className="text-sm text-emerald-700">Saved.</p>}

      <p className="text-xs text-brand-olive border-t border-brand-green/10 pt-4">
        Changes reach Google Wallet the next time a card is stamped. Apple passes update on
        their own refresh.
      </p>
    </div>
  );
}
