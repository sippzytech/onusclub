import { notFound } from "next/navigation";
import type { CardDesign, PublicMerchant } from "@onusclub/shared";
import { ApiCallError, apiFetch } from "@/lib/api";
import { googleClientId } from "@/lib/google";
import { frauncesItalic, jakarta } from "@/components/brand/fonts";
import { WalletCard } from "@/components/wallet-card";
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

  return (
    <main className={`${jakarta.className} min-h-screen bg-[#fbfaf7]`}>
      {/* The café's colour across the top, with a warm glow */}
      <div className="relative overflow-hidden pb-28 pt-10" style={{ backgroundColor: hero }}>
        <span aria-hidden className="pointer-events-none absolute -right-24 -top-24 h-72 w-72 rounded-full bg-[radial-gradient(circle,rgba(176,137,79,0.45),transparent_65%)]" />
        <span aria-hidden className="pointer-events-none absolute -bottom-32 -left-20 h-72 w-72 rounded-full bg-[radial-gradient(circle,rgba(255,255,255,0.12),transparent_65%)]" />
        <div className="relative mx-auto max-w-md px-6 text-center text-white">
          <span className="mx-auto grid h-16 w-16 place-items-center overflow-hidden rounded-2xl bg-white text-[18px] font-bold text-[#14271C] shadow-lg">
            {merchant.logoUrl ? (
              // eslint-disable-next-line @next/next/no-img-element -- the api's public URL.
              <img src={merchant.logoUrl} alt="" className="h-full w-full object-contain" />
            ) : (
              initials
            )}
          </span>
          <h1 className="mt-4 text-[13px] font-semibold uppercase tracking-[0.16em] text-white/75">{merchant.businessName}</h1>
          {first ? (
            <p className="mt-2 text-[32px] font-extrabold leading-[1.08] tracking-[-0.03em]">
              Collect {first.stampsRequired} stamps,{" "}
              <span className={`${frauncesItalic.className} font-normal text-[#e8c98f]`}>get a {(() => {
                  const r = first.rewardText.replace(/^(a|an)\s+/i, "");
                  return r.charAt(0).toLowerCase() + r.slice(1);
                })()}</span>
            </p>
          ) : (
            <p className="mt-2 text-[30px] font-extrabold leading-tight tracking-[-0.03em]">Loyalty card</p>
          )}
          <p className="mt-3 text-[14px] text-white/75">Your card lives in your phone’s wallet. No app needed.</p>
        </div>
      </div>

      <div className="relative mx-auto -mt-20 max-w-md px-5 pb-12">
        {first ? (
          <WalletCard
            className="ov-float"
            businessName={merchant.businessName}
            logoUrl={merchant.logoUrl}
            bannerUrl={merchant.bannerUrl ?? null}
            stampImageUrl={design?.stampImage ? merchant.stampImageUrl ?? null : null}
            design={design}
            current={0}
            total={first.stampsRequired}
            rewardText={first.rewardText}
          />
        ) : null}

        <div className="mt-5 rounded-[28px] bg-white p-6 shadow-[0_30px_70px_-40px_rgba(13,28,19,0.35)] ring-1 ring-black/5">
          {merchant.programs.length === 0 ? (
            <p className="text-[14px] text-[#14271C]">
              {merchant.businessName} hasn’t set up its loyalty card yet. Please check back soon!
            </p>
          ) : (
            <>
              <div>
                <PublicEnrolForm
                  slug={merchant.publicSlug}
                  programs={merchant.programs}
                  googleClientId={googleClientId()}
                  // Read HERE, in a server component, and passed down: a
                  // client component reading NEXT_PUBLIC_* gets the build-time
                  // value, which is empty in production. See lib/google.ts.
                  apiBase={process.env.NEXT_PUBLIC_API_BASE?.replace(/\/$/, "") ?? "http://localhost:4000"}
                />
              </div>
            </>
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
