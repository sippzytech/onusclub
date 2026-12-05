"use client";

import { useRef, useState } from "react";
import { ImageCropDialog, type CropShape } from "./image-crop-dialog";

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
  // The picked file, waiting in the crop dialog.
  const [cropping, setCropping] = useState<string | null>(null);
  const shape: CropShape = kind === "stamp" ? "circle" : kind === "banner" ? "wide" : "square";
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

  function onPick(file: File | undefined): void {
    if (!file) return;
    setError(null);
    // Crop first, then upload: a circle for the stamp, a square for the logo,
    // 16:9 for the banner. The dialog also resizes and re-encodes.
    setCropping(URL.createObjectURL(file));
  }

  function closeCrop(): void {
    if (cropping) URL.revokeObjectURL(cropping);
    setCropping(null);
  }

  async function onCropped(dataUrl: string): Promise<void> {
    closeCrop();
    await save(dataUrl.slice(dataUrl.indexOf(",") + 1), dataUrl);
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
            wide ? "h-14 w-[100px] rounded-lg" : kind === "stamp" ? "h-14 w-14 rounded-full" : "h-14 w-14 rounded-xl"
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
            onPick(e.target.files?.[0]);
            e.target.value = "";
          }}
        />
      </div>
      {error ? <p role="alert" className="mt-1.5 text-xs text-red-700">{error}</p> : null}
      {cropping ? (
        <ImageCropDialog
          src={cropping}
          shape={shape}
          title={kind === "stamp" ? "Crop your stamp" : kind === "banner" ? "Crop your banner" : "Crop your logo"}
          onCancel={closeCrop}
          onDone={(d) => void onCropped(d)}
        />
      ) : null}
    </div>
  );
}
