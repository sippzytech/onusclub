import Link from "next/link";
import { requireSession } from "@/lib/session";
import { DashboardShell } from "../dashboard-shell";
import { ScanClient } from "./scan-client";

export const dynamic = "force-dynamic";

export default async function ScanPage({
  searchParams,
}: {
  searchParams: { go?: string };
}): Promise<JSX.Element> {
  const { user, merchant, preferences, trial } = await requireSession();
  return (
    <DashboardShell
      trial={trial}
      user={user}
      merchant={merchant}
      isPremium={preferences.isPremium}
      breadcrumb={merchant.businessName}
      title="Scan a card"
      actions={
        <Link
          href="/dashboard"
          className="inline-flex h-10 items-center rounded-full px-4 text-[14px] font-semibold text-brand-olive ring-1 ring-brand-green/15 transition-colors hover:text-brand-green"
        >
          ← Overview
        </Link>
      }
    >
      <div className="max-w-3xl">
        <div className="rounded-[22px] bg-white p-6 ring-1 ring-brand-green/10">
          <p className="text-[14px] text-brand-olive">
            Ask the customer to open their card in Apple or Google Wallet, then
            point the camera at the QR code. A stamp card gets its stamp right
            away; a points card asks for the bill amount first.
          </p>
          <div className="mt-5">
            <ScanClient autoStart={searchParams.go === "1"} />
          </div>
        </div>
      </div>
    </DashboardShell>
  );
}
