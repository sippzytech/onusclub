"use client";

import { useEffect, useState } from "react";
import QRCode from "qrcode";

/**
 * Hand a customer their card when they did not join through the café's QR:
 * someone added by hand at the counter, or imported from a spreadsheet.
 *
 * The QR opens the customer's own card page (/c/<qr_token>), which has the
 * "Add to Apple Wallet" and "Add to Google Wallet" buttons. They scan it with
 * their phone camera, tap one, and the card is in their wallet. The email is
 * the same message a new card gets, offered as a choice rather than sent
 * without asking.
 */
export function SendCardPanel({
  cardId,
  qrToken,
  customerName,
  email,
  justAdded = false,
  onDone,
}: {
  cardId: string;
  qrToken: string;
  customerName: string;
  email: string | null;
  /** Wording for right after "Add customer". */
  justAdded?: boolean;
  onDone: () => void;
}): JSX.Element {
  const [qrSvg, setQrSvg] = useState<string | null>(null);
  const [mail, setMail] = useState<"idle" | "sending" | "sent" | "error">("idle");
  const [mailError, setMailError] = useState<string | null>(null);

  useEffect(() => {
    const url = `${window.location.origin}/c/${qrToken}`;
    QRCode.toString(url, { type: "svg", margin: 0, errorCorrectionLevel: "M", color: { dark: "#14271C", light: "#FFFFFF" } })
      .then(setQrSvg)
      .catch(() => setQrSvg(null));
  }, [qrToken]);

  async function sendEmail(): Promise<void> {
    setMail("sending");
    setMailError(null);
    const res = await fetch(`/api/cards/${cardId}/resend-invite`, { method: "POST" });
    const body = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string };
    if (res.ok && body.ok) {
      setMail("sent");
      return;
    }
    setMail("error");
    // The api's reasons are written for developers; say it plainly.
    setMailError("The email couldn’t be sent right now. Show them the QR instead, or try again later.");
  }

  const first = customerName.split(/\s+/)[0] || "them";

  return (
    <div>
      {justAdded ? (
        <p className="inline-flex items-center gap-2 rounded-full bg-[#D6E6CF] px-3 py-1 text-[12px] font-semibold text-brand-green">
          ✓ {customerName} added
        </p>
      ) : null}
      <h3 className="mt-3 text-[20px] font-extrabold tracking-tight text-brand-green">
        Give {first} their card
      </h3>
      <p className="mt-1 text-[13px] text-brand-olive">
        Ask them to scan this with their phone camera, then tap <strong className="text-brand-green">Add to Apple Wallet</strong> or{" "}
        <strong className="text-brand-green">Add to Google Wallet</strong>.
      </p>

      <div className="mt-5 grid place-items-center rounded-[24px] bg-brand-green p-6">
        <div className="rounded-[20px] bg-white p-4 shadow-xl">
          {qrSvg ? (
            <div className="h-52 w-52 [&>svg]:h-full [&>svg]:w-full" dangerouslySetInnerHTML={{ __html: qrSvg }} />
          ) : (
            <div className="h-52 w-52 animate-pulse rounded-xl bg-brand-cream" />
          )}
        </div>
        <p className="mt-3 text-[12px] font-semibold uppercase tracking-[0.16em] text-brand-cream/70">
          {customerName}’s card
        </p>
      </div>

      <div className="mt-5 rounded-2xl bg-brand-cream/60 p-4">
        <p className="text-[13px] font-semibold text-brand-green">Not with them right now?</p>
        {email ? (
          <>
            <p className="mt-0.5 text-[12.5px] text-brand-olive">We can email the card to {email}.</p>
            {mail === "sent" ? (
              <p className="mt-3 text-[13px] font-semibold text-[#2f6b4c]">✓ Sent to {email}</p>
            ) : (
              <button
                type="button"
                onClick={() => void sendEmail()}
                disabled={mail === "sending"}
                className="mt-3 inline-flex h-10 items-center rounded-full bg-white px-4 text-[13px] font-semibold text-brand-green ring-1 ring-brand-green/15 hover:ring-brand-green/40 disabled:opacity-50"
              >
                {mail === "sending" ? "Sending…" : "Email it to them"}
              </button>
            )}
            {mailError ? <p role="alert" className="mt-2 text-[12px] text-red-700">{mailError}</p> : null}
          </>
        ) : (
          <p className="mt-0.5 text-[12.5px] text-brand-olive">
            There’s no email address for them, so show this QR next time they’re in.
          </p>
        )}
      </div>

      <button
        type="button"
        onClick={onDone}
        className="mt-5 inline-flex h-11 w-full items-center justify-center rounded-full bg-brand-green text-[14px] font-semibold text-brand-cream hover:bg-brand-green-deep"
      >
        Done
      </button>
    </div>
  );
}
