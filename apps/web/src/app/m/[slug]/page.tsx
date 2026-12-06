import { notFound } from "next/navigation";
import type { CardDesign, PublicMerchant } from "@onusclub/shared";
import { ApiCallError, apiFetch } from "@/lib/api";
import { googleClientId } from "@/lib/google";
import { frauncesItalic, jakarta } from "@/components/brand/fonts";
import { WalletCard } from "@/components/wallet-card";
import { HeroBackdrop, HowItWorks, RollIn, ShinyTilt, Ticket } from "@/components/customer-bits";
import { PublicEnrolForm } from "./enrol-form";

export const dynamic = "force-dynamic";

/**
 * The page a customer lands on after scanning the café's counter QR.
 *
 * Redesigned to look like the café, not like OnUsClub: their colour behind
 * the top, their logo and name, and the actual card they are about to get
 * (banner, stamp icon or own stamp image) drawn by the same renderer as the
 * wallet passes. Then one short form.
 */
export default async function PublicMerchantPage({
  params,
}: {
  params: { slug: string };
}): Promise<JSX.Element> {
  let merchant: PublicMerchant;
  try {
    merchant = await apiFetch<PublicMerchant>(`/v1/public/m/${params.slug}`);
  } catch (err) {
    if (err instanceof ApiCallError && err.status === 404) notFound();
    throw err;
  }

  const first = merchant.programs[0];
  const design = (first?.design ?? null) as Partial<CardDesign> | null;
  const hero = design?.backgroundColor ?? merchant.brandColor ?? "#14271C";
  const initials =
    merchant.businessName
      .split(/\s+/)
      .map((w) => w[0])
      .slice(0, 2)
      .join("")
      .toUpperCase() || "OC";
  const reward = first ? first.rewardText.replace(/^(a|an)\s+/i, "") : "";
  const rewardLower = reward.charAt(0).toLowerCase() + reward.slice(1);

  return (
    <main className={`${jakarta.className} min-h-screen overflow-x-hidden bg-[#fbfaf7]`}>
      <div className="relative overflow-hidden pb-32 pt-10" style={{ backgroundColor: hero }}>
        <HeroBackdrop businessName={merchant.businessName} />
        <div className="relative mx-auto max-w-md px-6 text-center text-white">
          <span className="ov-pop mx-auto grid h-16 w-16 rotate-[-4deg] place-items-center overflow-hidden rounded-2xl bg-white text-[18px] font-bold text-[#14271C] shadow-lg ring-4 ring-white/20">
            {merchant.logoUrl ? (
              // eslint-disable-next-line @next/next/no-img-element -- the api's public URL.
              <img src={merchant.logoUrl} alt="" className="h-full w-full object-contain" />
            ) : (
              initials
            )}
          </span>
          <h1 className="mt-4 text-[13px] font-semibold uppercase tracking-[0.16em] text-white/75">{merchant.businessName}</h1>
          {first ? (
            <p className="mt-2 text-[34px] font-extrabold leading-[1.08] tracking-[-0.03em]">
              <RollIn text={`Collect ${first.stampsRequired} stamps,`} />{" "}
              <span className={`${frauncesItalic.className} font-normal text-[#e8c98f]`}>
                <RollIn text={`get a ${rewardLower}`} start={0.3} />
              </span>
            </p>
          ) : (
            <p className="mt-2 text-[30px] font-extrabold leading-tight tracking-[-0.03em]">Loyalty card</p>
          )}
          <div className="ov-fade mt-4 flex flex-wrap justify-center gap-1.5 text-[12px] font-semibold" style={{ animationDelay: "0.8s" }}>
            {["Free", "No app", "Lives in your wallet"].map((t) => (
              <span key={t} className="rounded-full bg-white/12 px-3 py-1 text-white/90 ring-1 ring-white/20 backdrop-blur">
                {t}
              </span>
            ))}
          </div>
        </div>
      </div>

      <div className="relative mx-auto -mt-24 max-w-md px-5 pb-12">
        {first ? (
          <>
            <ShinyTilt>
              <WalletCard
                demo
                businessName={merchant.businessName}
                logoUrl={merchant.logoUrl}
                bannerUrl={merchant.bannerUrl ?? null}
                stampImageUrl={design?.stampImage ? merchant.stampImageUrl ?? null : null}
                design={design}
                current={0}
                total={first.stampsRequired}
                rewardText={first.rewardText}
              />
            </ShinyTilt>
            <p className={`${frauncesItalic.className} mt-4 text-center text-[16px] text-[#5f6b58]`}>
              <span aria-hidden className="mr-1 inline-block -rotate-12 text-[#b0894f]">↑</span>
              this could be you in a few visits
            </p>

            <div className="mt-8">
              <HowItWorks total={first.stampsRequired} reward={rewardLower} />
            </div>
          </>
        ) : null}

        <div className="mt-8">
          {merchant.programs.length === 0 ? (
            <div className="rounded-[28px] bg-white p-6 ring-1 ring-black/5">
              <p className="text-[14px] text-[#14271C]">
                {merchant.businessName} hasn’t set up its loyalty card yet. Please check back soon!
              </p>
            </div>
          ) : (
            <Ticket
              stub={
                <div className="flex items-center gap-4">
                  <span className="grid h-14 w-14 shrink-0 rotate-[-8deg] place-items-center rounded-full border-2 border-dashed border-[#b0894f] text-[24px]">
                    🎟️
                  </span>
                  <div className="min-w-0">
                    <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#b0894f]">Your card is waiting</p>
                    <p className="mt-0.5 text-[15px] font-bold leading-snug text-[#14271C]">
                      {first ? `${first.stampsRequired} stamps and the ${rewardLower} is on us` : merchant.businessName}
                    </p>
                  </div>
                </div>
              }
            >
              <PublicEnrolForm
                slug={merchant.publicSlug}
                programs={merchant.programs}
                googleClientId={googleClientId()}
                // Read HERE, in a server component, and passed down: a
                // client component reading NEXT_PUBLIC_* gets the build-time
                // value, which is empty in production. See lib/google.ts.
                apiBase={process.env.NEXT_PUBLIC_API_BASE?.replace(/\/$/, "") ?? "http://localhost:4000"}
              />
            </Ticket>
          )}
        </div>

        <p className="mt-6 text-center text-[12px] text-[#5f6b58]">
          Powered by{" "}
          <a href="https://onusclub.com" className="font-semibold underline-offset-4 hover:underline">
            OnUsClub
          </a>
        </p>
      </div>
    </main>
  );
}
