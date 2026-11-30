"use client";

import { useEffect, useState } from "react";
import QRCode from "qrcode";

export function QrShareCard({ publicUrl }: { publicUrl: string }): JSX.Element {
  const [qrSvg, setQrSvg] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    QRCode.toString(publicUrl, { type: "svg", margin: 1, width: 200 })
      .then(setQrSvg)
      .catch(() => setQrSvg(null));
  }, [publicUrl]);

  async function copyUrl(): Promise<void> {
    await navigator.clipboard.writeText(publicUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  }

  async function downloadPng(): Promise<void> {
    const dataUrl = await QRCode.toDataURL(publicUrl, { margin: 2, width: 1024 });
    const a = document.createElement("a");
    a.href = dataUrl;
    a.download = "onusclub-signup-qr.png";
    document.body.appendChild(a);
    a.click();
    a.remove();
  }

  return (
    <section className="grid items-center gap-8 rounded-[28px] bg-brand-cream/70 p-6 sm:p-8 md:grid-cols-[auto_1fr]">
      <div className="mx-auto md:mx-0">
        <div className="rounded-[24px] bg-white p-4 shadow-[0_24px_50px_-30px_rgba(13,28,19,0.45)] ring-1 ring-brand-green/5">
          {qrSvg ? (
            <div className="h-[200px] w-[200px]" dangerouslySetInnerHTML={{ __html: qrSvg }} />
          ) : (
            <div className="h-[200px] w-[200px] animate-pulse rounded-xl bg-brand-cream" />
          )}
        </div>
        <p className="mt-3 text-center text-xs font-semibold uppercase tracking-[0.14em] text-brand-olive">
          Scan to join
        </p>
      </div>
      <div className="min-w-0 space-y-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-brand-gold">Customer signup</p>
          <h3 className="mt-1 text-[22px] font-extrabold tracking-tight text-brand-green">Your QR code</h3>
        </div>
        <p className="text-[15px] leading-relaxed text-brand-olive">
          Print this and put it on your counter. Customers scan with their phone, fill in their details, and the
          loyalty card lands in their wallet — no app to download.
        </p>
        <p className="break-all rounded-xl bg-white px-4 py-3 text-sm text-brand-green ring-1 ring-brand-green/10">
          {publicUrl}
        </p>
        <div className="flex flex-wrap gap-2">
          <button
            onClick={() => void downloadPng()}
            className="inline-flex h-11 items-center rounded-full bg-brand-green px-5 text-sm font-semibold text-white transition-colors hover:bg-brand-green-deep"
          >
            Download PNG
          </button>
          <button
            onClick={() => void copyUrl()}
            className="inline-flex h-11 items-center rounded-full border border-brand-green/15 bg-white px-5 text-sm font-semibold text-brand-green transition-colors hover:border-brand-gold"
          >
            {copied ? "Copied!" : "Copy link"}
          </button>
          <a
            href={publicUrl}
            target="_blank"
            rel="noreferrer"
            className="inline-flex h-11 items-center rounded-full border border-brand-green/15 bg-white px-5 text-sm font-semibold text-brand-green transition-colors hover:border-brand-gold"
          >
            Preview
          </a>
        </div>
      </div>
    </section>
  );
}
