import { redirect } from "next/navigation";

/**
 * Analytics is now part of the Overview, behind "View more details" (the
 * owner asked for one page instead of two that repeated each other). Old
 * links and bookmarks land there with the details open and the same range.
 */
export default function AnalyticsPage({
  searchParams,
}: {
  searchParams: { range?: string };
}): never {
  const range = searchParams.range && searchParams.range !== "30d" ? `&range=${encodeURIComponent(searchParams.range)}` : "";
  redirect(`/dashboard?details=1${range}#details`);
}
