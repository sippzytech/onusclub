"use client";

import { useRef, useState } from "react";

/**
 * One upload box for the café's logo or banner. Saves as soon as a file is
 * picked (PATCH /api/me/branding, the same endpoint Settings uses) so the
 * image is on every pass without a separate Save, and reports the data: URI
 * up so the live card shows it at once.
 */
export function BrandImageUpload({
  kind,
  label,
  hint,
  initialUrl,
  onChange,
}: {
  kind: "logo" | "banner" | "stamp";
  label: string;
  hint: string;
  initialUrl: string | null;
  /** The image to show on the preview, or null once removed. */
  onChange: (url: string | null) => void;
}): JSX.Element {
  const input = useRef<HTMLInputElement>(null);
  const [url, setUrl] = useState<string | null>(initialUrl);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const field = kind === "logo" ? "logoBase64" : kind === "banner" ? "bannerBase64" : "stampImageBase64";

  async function save(base64: string | null, preview: string | null): Promise<void> {
    setPending(true);
    setError(null);
    const res = await fetch("/api/me/branding", {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ [field]: base64 }),
    });
    setPending(false);
    if (!res.ok) {
      // The api's messages here are written for an owner: too big, too small,
      // not a PNG or JPEG.
      const body = (await res.json().catch(() => ({}))) as { error?: string };
      setError(body.error ?? "Could not upload that image.");
      return;
    }
    setUrl(preview);
    onChange(preview);
  }

  async function onPick(file: File | undefined): Promise<void> {
    if (!file) return;
    setError(null);
    try {
      const dataUrl = await shrink(file, kind);
      await save(dataUrl.slice(dataUrl.indexOf(",") + 1), dataUrl);
    } catch {
      setError("That file could not be read as an image. Please use a PNG or JPG.");
    }
  }

  const wide = kind === "banner";

  return (
    <div>
      {label ? (
        <span className="mb-1.5 block text-sm font-semibold text-brand-green">
          {label} <span className="font-normal text-brand-olive">(optional)</span>
        </span>
      ) : null}
      <div className="flex items-center gap-4 rounded-xl border border-dashed border-brand-green/20 bg-brand-cream/40 p-3">
        <div
          className={`grid shrink-0 place-items-center overflow-hidden bg-white ring-1 ring-brand-green/10 ${
            wide ? "h-14 w-36 rounded-lg" : "h-14 w-14 rounded-xl"
          }`}
        >
          {url ? (
            // eslint-disable-next-line @next/next/no-img-element -- data: URI or the api's public URL.
            <img src={url} alt="" className={`h-full w-full ${wide ? "object-cover" : "object-contain p-1"}`} />
          ) : (
            <span className="text-[11px] text-brand-olive">{wide ? "No banner" : kind === "stamp" ? "No image" : "No logo"}</span>
          )}
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-xs leading-snug text-brand-olive">{hint}</p>
          <div className="mt-2 flex flex-wrap gap-2">
            <button
              type="button"
              disabled={pending}
              onClick={() => input.current?.click()}
              className="inline-flex h-9 items-center rounded-full bg-brand-green px-4 text-xs font-semibold text-white hover:bg-brand-green-deep disabled:opacity-50"
            >
              {pending ? "Uploading…" : url ? "Change" : "Upload"}
            </button>
            {url ? (
              <button
                type="button"
                disabled={pending}
                onClick={() => void save(null, null)}
                className="inline-flex h-9 items-center rounded-full px-3 text-xs font-semibold text-brand-olive hover:text-brand-green disabled:opacity-50"
              >
                Remove
              </button>
            ) : null}
          </div>
        </div>
        <input
          ref={input}
          type="file"
          accept="image/png,image/jpeg"
          className="hidden"
          onChange={(e) => {
            void onPick(e.target.files?.[0]);
            e.target.value = "";
          }}
        />
      </div>
      {error ? <p role="alert" className="mt-1.5 text-xs text-red-700">{error}</p> : null}
    </div>
  );
}

/**
 * Resize in the browser before upload. Photos straight off a phone are often
 * 3–8 MB, well over the api's 2 MB limit, and far bigger than a wallet strip
 * needs (Apple draws it at most 1125 px wide). Banners become a JPEG up to
 * 1600 px wide; logos a PNG up to 1024 px, keeping transparency. A file that
 * is already small enough is still re-encoded, which also strips metadata
 * such as GPS location from phone photos.
 */
async function shrink(file: File, kind: "logo" | "banner" | "stamp"): Promise<string> {
  const bitmap = await createImageBitmap(file);
  // A stamp is drawn at most ~140 px on a phone, so 512 is plenty.
  const max = kind === "banner" ? 1600 : kind === "stamp" ? 512 : 1024;
  const scale = Math.min(1, max / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("no canvas");
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return kind === "banner" ? canvas.toDataURL("image/jpeg", 0.85) : canvas.toDataURL("image/png");
}
