import type React from "react";
import { notFound } from "next/navigation";
import QRCode from "qrcode";
import type { CardDesign, PublicCardView } from "@onusclub/shared";
import { ApiCallError, apiFetch } from "@/lib/api";
import { frauncesItalic, jakarta } from "@/components/brand/fonts";
import { WalletCard } from "@/components/wallet-card";
import { Confetti, HeroBackdrop, RollIn, ShinyTilt, StampJourney, Ticket } from "@/components/customer-bits";

export const dynamic = "force-dynamic";

function apiBase(): string {
  return process.env.NEXT_PUBLIC_API_BASE?.replace(/\/$/, "") ?? "http://localhost:4000";
}

/**
 * A customer's own card, in the browser: where they land after joining, from
 * the card email, or from "Send card". Redesigned like the join page: the
 * café's colour and logo, their real card with its progress, the two Add to
 * Wallet buttons, and the card's QR.
 *
 * The QR is new and it matters: it encodes the card's qr_token, exactly what
 * the Apple and Google passes carry and what the Scan page reads, so a
 * customer who never saved the card can still be stamped from this page.
 * The token is already in this page's URL, so showing it gives nothing away.
 * It is drawn in UPPERCASE; see the note at the QR below.
 */
export default async function PublicCardPage({
  params,
}: {
  params: { qrToken: string };
}): Promise<JSX.Element> {
  let card: PublicCardView;
  try {
    card = await apiFetch<PublicCardView>(`/v1/public/c/${params.qrToken}`);
  } catch (err) {
    if (err instanceof ApiCallError && err.status === 404) notFound();
    throw err;
  }

  // currentValue / targetValue / unitLabel cover both program types; the
  // legacy stamp aliases are still populated for older snapshots.
  const current = card.currentValue ?? card.stampsCurrent;
  const target = card.targetValue ?? card.stampsRequired;
  const unit = card.unitLabel ?? "stamps";
  const unitSingular = unit === "points" ? "point" : "stamp";
  const remaining = Math.max(0, target - current);
  const eligible = target > 0 && current >= target;
  const design = {
    ...(card.brandColor ? { backgroundColor: card.brandColor } : {}),
    ...((card.design ?? {}) as Partial<CardDesign>),
  } as Partial<CardDesign>;
  const hero = design.backgroundColor ?? "#14271C";
  const first = (card.customerName ?? "").split(/\s+/)[0];
  // UPPERCASE on purpose: hex in capitals fits QR "alphanumeric" mode, which
  // the dashboard scanner (html5-qrcode) reads reliably; the same token in
  // lowercase did not decode in testing. The scanner lowercases what it reads.
  const qrSvg = await QRCode.toString(params.qrToken.toUpperCase(), {
    type: "svg",
    margin: 0,
    errorCorrectionLevel: "M",
    color: { dark: "#14271C", light: "#FFFFFF" },
  });
  const initials =
    card.businessName
      .split(/\s+/)
      .map((w) => w[0])
      .slice(0, 2)
      .join("")
      .toUpperCase() || "OC";
  const reward = card.rewardText.replace(/^(a|an)\s+/i, "");
  const rewardLower = reward.charAt(0).toLowerCase() + reward.slice(1);

  return (
    <main className={`${jakarta.className} min-h-screen overflow-x-hidden bg-[#fbfaf7]`}>
      <div className="relative overflow-hidden pb-32 pt-10" style={{ backgroundColor: hero }}>
        <HeroBackdrop businessName={card.businessName} />
        {eligible && card.status === "active" ? <Confetti /> : null}
        <div className="relative mx-auto max-w-md px-6 text-center text-white">
          <span className="ov-pop mx-auto grid h-14 w-14 rotate-[-4deg] place-items-center overflow-hidden rounded-2xl bg-white text-[16px] font-bold text-[#14271C] shadow-lg ring-4 ring-white/20">
            {card.logoUrl ? (
              // eslint-disable-next-line @next/next/no-img-element -- the api's public URL.
              <img src={card.logoUrl} alt="" className="h-full w-full object-contain" />
            ) : (
              initials
            )}
          </span>
          <h1 className="mt-3 text-[13px] font-semibold uppercase tracking-[0.16em] text-white/75">{card.businessName}</h1>
          <p className="mt-2 text-[32px] font-extrabold leading-[1.1] tracking-[-0.03em]">
            {card.status !== "active" ? (
              "Your loyalty card"
            ) : eligible ? (
              <>
                <RollIn text={first ? `${first}, your` : "Your"} />{" "}
                <span className={`${frauncesItalic.className} font-normal text-[#e8c98f]`}>
                  <RollIn text={`${rewardLower} is ready`} start={0.2} />
                </span>
              </>
            ) : (
              <>
                {first ? <RollIn text={`Hi ${first},`} /> : null}{" "}
                <span className={`${frauncesItalic.className} font-normal text-[#e8c98f]`}>
                  <RollIn text={`${remaining} more ${remaining === 1 ? unitSingular : unit}`} start={0.15} />
                </span>{" "}
                <RollIn text="to go" start={0.4} />
              </>
            )}
          </p>
        </div>
      </div>

      <div className="relative mx-auto -mt-24 max-w-md space-y-4 px-5 pb-12">
        <ShinyTilt>
        <WalletCard
          businessName={card.businessName}
          logoUrl={card.logoUrl ?? null}
          bannerUrl={card.programType === "stamp" ? card.bannerUrl ?? null : null}
          stampImageUrl={design.stampImage ? card.stampImageUrl ?? null : null}
          design={design}
          current={Math.min(current, target)}
          total={card.programType === "stamp" ? target : 0}
          rewardText={card.rewardText}
        />
        </ShinyTilt>
        <div className="h-2" />

        {card.status === "expired" ? (
          <div className="rounded-[22px] bg-white p-5 text-[14px] text-[#14271C] ring-1 ring-black/5">
            <p className="font-bold">This card has expired</p>
            <p className="mt-1 text-[#5f6b58]">Ask {card.businessName} for a new card on your next visit.</p>
          </div>
        ) : card.status === "blocked" ? (
          <div className="rounded-[22px] border border-red-200 bg-red-50 p-5 text-[14px] text-red-800">
            <p className="font-bold">This card is blocked</p>
            <p className="mt-1 text-red-700">Please contact {card.businessName}.</p>
          </div>
        ) : eligible ? (
          <div className="ov-pop relative overflow-hidden rounded-[22px] bg-[#f6e7c6] p-5 text-[#5b3f0f]">
            <Confetti />
            <p className="relative text-[17px] font-extrabold">🎉 Reward unlocked</p>
            <p className="relative mt-1 text-[14px]">
              Show this card at {card.businessName} to get your <strong>{card.rewardText}</strong>.
            </p>
          </div>
        ) : (
          <div className="rounded-[22px] bg-white p-5 ring-1 ring-black/5">
            <div className="flex items-baseline justify-between gap-3">
              <p className="text-[15px] font-bold text-[#14271C]">
                {current} of {target} {unit}
              </p>
              <p className="text-[12px] text-[#5f6b58]">
                {card.rewardsRedeemed > 0
                  ? `${card.rewardsRedeemed} reward${card.rewardsRedeemed === 1 ? "" : "s"} so far 🏆`
                  : "First reward coming up"}
              </p>
            </div>
            {card.programType === "stamp" && target <= 30 ? (
              <div className="mt-4">
                <StampJourney current={current} total={target} />
              </div>
            ) : (
              <div className="mt-3 h-2.5 overflow-hidden rounded-full bg-[#14271C]/10">
                <span
                  className="ov-grow-x block h-full rounded-full bg-[#b0894f]"
                  style={{ width: `${target > 0 ? Math.max(4, Math.min(100, (current / target) * 100)) : 0}%` }}
                />
              </div>
            )}
            <p className={`${frauncesItalic.className} mt-4 text-[15px] text-[#5f6b58]`}>
              {remaining === 1
                ? `So close. One more visit and the ${rewardLower} is yours.`
                : current === 0
                  ? `Your first ${unitSingular} comes on your next visit.`
                  : `${remaining} more ${unit} for a ${rewardLower}. Keep going!`}
            </p>
          </div>
        )}

        {card.status === "active" ? (
          <div className="rounded-[22px] bg-white p-5 ring-1 ring-black/5">
            <p className="text-[16px] font-extrabold tracking-tight text-[#14271C]">Save it to your phone</p>
            <p className="mt-1 text-[13px] text-[#5f6b58]">
              Then it’s always with you, and your {unit} update by themselves.
            </p>
            <div className="mt-4 grid gap-2">
              <a
                href={`${apiBase()}/v1/public/c/${params.qrToken}/apple-pass`}
                className="inline-flex h-12 items-center justify-center gap-2 rounded-full bg-black text-[14px] font-bold text-white hover:bg-[#222]"
              >
                <svg viewBox="0 0 24 24" className="h-4 w-4" fill="currentColor" aria-hidden><path d="M16.4 12.6c0-2.3 1.9-3.4 2-3.5-1.1-1.6-2.8-1.8-3.4-1.8-1.4-.2-2.8.9-3.5.9s-1.8-.8-3-.8c-1.5 0-3 .9-3.8 2.3-1.6 2.8-.4 7 1.2 9.3.8 1.1 1.7 2.4 2.9 2.3 1.2 0 1.6-.7 3-.7s1.8.7 3 .7c1.3 0 2.1-1.1 2.8-2.3.9-1.3 1.3-2.6 1.3-2.6-.1 0-2.5-1-2.5-3.8zM14.1 5.8c.6-.8 1.1-1.8 1-2.8-.9 0-2 .6-2.6 1.4-.6.7-1.1 1.7-1 2.7 1 .1 2-.5 2.6-1.3z" /></svg>
                Add to Apple Wallet
              </a>
              {card.walletSaveUrl ? (
                <a
                  href={card.walletSaveUrl}
                  className="inline-flex h-12 items-center justify-center rounded-full bg-[#14271C] text-[14px] font-bold text-white hover:bg-[#0d1c13]"
                >
                  Add to Google Wallet
                </a>
              ) : null}
            </div>
          </div>
        ) : null}

        {card.status === "active" ? (
          <Ticket
            stub={
              <div className="text-center">
                <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#b0894f]">At the counter</p>
                <p className="mt-1 text-[17px] font-extrabold tracking-tight text-[#14271C]">
                  Show this, get your {unitSingular}
                </p>
              </div>
            }
          >
            <div className="relative mx-auto w-48 rounded-2xl bg-white p-3 ring-1 ring-black/10">
              {/* viewfinder corners */}
              <span aria-hidden className="absolute -left-1.5 -top-1.5 h-5 w-5 rounded-tl-lg border-l-[3px] border-t-[3px] border-[#b0894f]" />
              <span aria-hidden className="absolute -right-1.5 -top-1.5 h-5 w-5 rounded-tr-lg border-r-[3px] border-t-[3px] border-[#b0894f]" />
              <span aria-hidden className="absolute -bottom-1.5 -left-1.5 h-5 w-5 rounded-bl-lg border-b-[3px] border-l-[3px] border-[#b0894f]" />
              <span aria-hidden className="absolute -bottom-1.5 -right-1.5 h-5 w-5 rounded-br-lg border-b-[3px] border-r-[3px] border-[#b0894f]" />
              <div className="[&>svg]:h-auto [&>svg]:w-full" dangerouslySetInnerHTML={{ __html: qrSvg }} />
              <span
                aria-hidden
                className="ov-scanline pointer-events-none absolute inset-x-2 top-3 h-[2px] rounded bg-[#b0894f]/70 shadow-[0_0_10px_2px_rgba(176,137,79,0.45)]"
                style={{ "--ov-scan": "160px" } as React.CSSProperties}
              />
            </div>
            <p className="mt-3 text-center font-mono text-[11px] tracking-[0.2em] text-[#5f6b58]">
              No. {params.qrToken.slice(0, 8).toUpperCase()}
            </p>
          </Ticket>
        ) : null}

        {/* The review ask.
         *
         * ⚠️ NOTHING IS OFFERED IN RETURN, AND NOTHING MAY BE. Google's Fake
         * Engagement policy prohibits incentivising reviews (loyalty points by
         * name) and the penalty lands on the café's own listing. There is also
         * deliberately no "did you enjoy it?" step: asking only happy
         * customers is "review gating" and is banned separately.
         *
         * Whether to show it is decided by the api (showReviewPrompt in
         * routes/public.ts). The page only renders what it is handed.
         */}
        {card.reviewUrl ? (
          <a
            href={`${apiBase()}/v1/public/c/${params.qrToken}/review`}
            target="_blank"
            rel="noopener noreferrer"
            className="block rounded-[22px] bg-white p-5 ring-1 ring-black/5 transition-shadow hover:ring-black/15"
          >
            <p className="text-[15px] font-bold text-[#14271C]">Enjoying {card.businessName}?</p>
            <p className="mt-1 text-[13px] text-[#5f6b58]">
              A quick Google review helps other people find them. Takes about thirty seconds.
            </p>
            <p className="mt-3 text-[13px] font-bold text-[#14271C]">Leave a review →</p>
          </a>
        ) : null}

        <p className="pt-2 text-center text-[12px] text-[#5f6b58]">
          Powered by{" "}
          <a href="https://onusclub.com" className="font-semibold underline-offset-4 hover:underline">
            OnUsClub
          </a>
        </p>
      </div>
    </main>
  );
}
