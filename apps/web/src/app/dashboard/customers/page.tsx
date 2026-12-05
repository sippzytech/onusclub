import type { Card, Customer } from "@onusclub/shared";
import { apiFetch } from "@/lib/api";
import { requireSession } from "@/lib/session";
import { DashboardShell } from "../dashboard-shell";
import { CustomersBoard } from "./customers-board";

export const dynamic = "force-dynamic";

export default async function CustomersPage({
  searchParams,
}: {
  searchParams: { open?: string };
}): Promise<JSX.Element> {
  const { jwt, user, merchant, preferences, trial } = await requireSession();
  const [{ customers }, { cards }, { programs }] = await Promise.all([
    apiFetch<{ customers: Customer[] }>("/v1/customers", { jwt }),
    // Each row shows its card's progress and last visit.
    apiFetch<{ cards: Card[] }>("/v1/cards", { jwt }),
    // Offered as an optional "give everyone a card" step on import.
    apiFetch<{ programs: Array<{ id: string; name: string }> }>("/v1/programs", { jwt }),
  ]);

  return (
    <DashboardShell
      trial={trial}
      user={user}
      merchant={merchant}
      isPremium={preferences.isPremium}
      breadcrumb={merchant.businessName}
      title={`Customers · ${customers.length}`}
    >
      <CustomersBoard customers={customers} cards={cards} programs={programs} openCustomerId={searchParams.open} />
    </DashboardShell>
  );
}
