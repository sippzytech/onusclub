"use client";

import { useCallback, useEffect, useRef, useState, type PointerEvent } from "react";

/**
 * Crop a picked photo before it is uploaded: drag to move, slider to zoom,
 * inside a fixed frame. The frame's shape is set by what the image is for:
 * a circle for the stamp, a square for the logo, 16:9 for the banner.
 *
 * No library: the whole job is one transform and one canvas draw, and the
 * dashboard has no image dependency to reuse.
 *
 * Output is re-encoded on a canvas, which also strips metadata such as GPS
 * location from phone photos (the job `shrink()` used to do).
 */

export type CropShape = "circle" | "square" | "wide";

const SHAPES: Record<CropShape, { aspect: number; outW: number; type: "image/png" | "image/jpeg" }> = {
  // A stamp is drawn at most ~140 px on a phone; PNG keeps the transparent
  // corners outside the circle.
  circle: { aspect: 1, outW: 512, type: "image/png" },
  square: { aspect: 1, outW: 1024, type: "image/png" },
  // 16:9 at 1600 px wide, JPEG: a photo, and the api's limit is 2 MB.
  wide: { aspect: 16 / 9, outW: 1600, type: "image/jpeg" },
};

const MAX_ZOOM = 4;

export function ImageCropDialog({
  src,
  shape,
  title,
  onCancel,
  onDone,
}: {
  /** An object URL or data: URI of the picked file. */
  src: string;
  shape: CropShape;
  title: string;
  onCancel: () => void;
  /** The cropped image as a data: URI. */
  onDone: (dataUrl: string) => void;
}): JSX.Element {
  const { aspect, outW, type } = SHAPES[shape];
  const [img, setImg] = useState<HTMLImageElement | null>(null);
  const [failed, setFailed] = useState(false);
  const [frameW, setFrameW] = useState(320);
  const frameH = frameW / aspect;
  const [zoom, setZoom] = useState(1);
  // Top-left of the drawn image, relative to the frame, in screen pixels.
  const [pos, setPos] = useState({ x: 0, y: 0 });
  const drag = useRef<{ id: number; x: number; y: number; ox: number; oy: number } | null>(null);

  // Fit the frame to the dialog on small phones.
  useEffect(() => {
    // Dialog margin 16 + card padding 24 + frame padding 16, each side.
    const fit = (): void => setFrameW(Math.min(340, window.innerWidth - 112));
    fit();
    window.addEventListener("resize", fit);
    return () => window.removeEventListener("resize", fit);
  }, []);

  useEffect(() => {
    const el = new Image();
    el.onload = () => setImg(el);
    el.onerror = () => setFailed(true);
    el.src = src;
  }, [src]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === "Escape") onCancel();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onCancel]);

  // Zoom 1 = the image just covers the frame.
  const base = img ? Math.max(frameW / img.naturalWidth, frameH / img.naturalHeight) : 1;
  const scale = base * zoom;
  const drawnW = img ? img.naturalWidth * scale : 0;
  const drawnH = img ? img.naturalHeight * scale : 0;

  const clamp = useCallback(
    (x: number, y: number, w: number, h: number) => ({
      x: Math.min(0, Math.max(frameW - w, x)),
      y: Math.min(0, Math.max(frameH - h, y)),
    }),
    [frameW, frameH]
  );

  // Centre the image whenever it (or the frame size) changes.
  useEffect(() => {
    if (!img) return;
    const s = Math.max(frameW / img.naturalWidth, frameH / img.naturalHeight);
    setZoom(1);
    setPos({ x: (frameW - img.naturalWidth * s) / 2, y: (frameH - img.naturalHeight * s) / 2 });
  }, [img, frameW, frameH]);

  function changeZoom(next: number): void {
    if (!img) return;
    // Zoom around the frame's centre, so the part in the middle stays put.
    const nextScale = base * next;
    const cx = frameW / 2;
    const cy = frameH / 2;
    const x = cx - (cx - pos.x) * (nextScale / scale);
    const y = cy - (cy - pos.y) * (nextScale / scale);
    setZoom(next);
    setPos(clamp(x, y, img.naturalWidth * nextScale, img.naturalHeight * nextScale));
  }

  function onPointerDown(e: PointerEvent<HTMLDivElement>): void {
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { id: e.pointerId, x: e.clientX, y: e.clientY, ox: pos.x, oy: pos.y };
  }
  function onPointerMove(e: PointerEvent<HTMLDivElement>): void {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    setPos(clamp(d.ox + e.clientX - d.x, d.oy + e.clientY - d.y, drawnW, drawnH));
  }
  function onPointerUp(): void {
    drag.current = null;
  }

  function done(): void {
    if (!img) return;
    const outH = Math.round(outW / aspect);
    const canvas = document.createElement("canvas");
    canvas.width = outW;
    canvas.height = outH;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    if (type === "image/jpeg") {
      // JPEG has no transparency; a see-through photo gets white, not black.
      ctx.fillStyle = "#FFFFFF";
      ctx.fillRect(0, 0, outW, outH);
    }
    if (shape === "circle") {
      ctx.beginPath();
      ctx.arc(outW / 2, outH / 2, outW / 2, 0, Math.PI * 2);
      ctx.clip();
    }
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(img, -pos.x / scale, -pos.y / scale, frameW / scale, frameH / scale, 0, 0, outW, outH);
    onDone(type === "image/jpeg" ? canvas.toDataURL(type, 0.85) : canvas.toDataURL(type));
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={title}
      className="fixed inset-0 z-50 grid place-items-center bg-black/60 p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onCancel();
      }}
    >
      <div className="w-full max-w-[420px] rounded-[28px] bg-white p-6 shadow-2xl">
        <h3 className="text-lg font-extrabold tracking-[-0.01em] text-brand-green">{title}</h3>
        <p className="mt-1 text-sm text-brand-olive">Drag to move. Use the slider to zoom.</p>

        <div className="mt-5 grid place-items-center rounded-2xl bg-brand-cream/60 p-4">
          {failed ? (
            <p className="py-10 text-sm text-red-700">That file could not be read as an image. Please use a PNG or JPG.</p>
          ) : (
            <div
              className={`relative touch-none select-none overflow-hidden bg-[repeating-conic-gradient(#e9e5da_0_25%,#fff_0_50%)] bg-[length:16px_16px] ${
                shape === "circle" ? "rounded-full" : "rounded-lg"
              } ${img ? "cursor-grab active:cursor-grabbing" : ""}`}
              style={{ width: frameW, height: frameH }}
              onPointerDown={onPointerDown}
              onPointerMove={onPointerMove}
              onPointerUp={onPointerUp}
              onPointerCancel={onPointerUp}
            >
              {img ? (
                // eslint-disable-next-line @next/next/no-img-element -- a local object URL being cropped.
                <img
                  src={src}
                  alt=""
                  draggable={false}
                  className="pointer-events-none absolute left-0 top-0 max-w-none"
                  style={{ width: drawnW, height: drawnH, transform: `translate(${pos.x}px, ${pos.y}px)` }}
                />
              ) : null}
              <div
                aria-hidden
                className={`pointer-events-none absolute inset-0 ring-2 ring-inset ring-white/80 ${
                  shape === "circle" ? "rounded-full" : "rounded-lg"
                }`}
              />
            </div>
          )}
        </div>

        <label className="mt-5 flex items-center gap-3 text-sm text-brand-olive">
          <span aria-hidden>−</span>
          <input
            type="range"
            min={1}
            max={MAX_ZOOM}
            step={0.01}
            value={zoom}
            onChange={(e) => changeZoom(Number(e.target.value))}
            aria-label="Zoom"
            className="flex-1 accent-brand-green"
            disabled={!img}
          />
          <span aria-hidden>+</span>
        </label>

        <div className="mt-6 flex justify-end gap-2">
          <button
            type="button"
            onClick={onCancel}
            className="inline-flex h-11 items-center rounded-full px-5 text-sm font-semibold text-brand-olive hover:text-brand-green"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={done}
            disabled={!img}
            className="inline-flex h-11 items-center rounded-full bg-brand-green px-6 text-sm font-semibold text-white hover:bg-brand-green-deep disabled:opacity-50"
          >
            Use this
          </button>
        </div>
      </div>
    </div>
  );
}
