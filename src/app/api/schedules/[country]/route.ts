import { NextResponse } from "next/server";
import { getBundledSchedulesForCountry } from "@/lib/pricing/schedule-registry";

export async function GET(
  _req: Request,
  context: { params: Promise<{ country: string }> },
) {
  const { country } = await context.params;
  const countryCode = country.toUpperCase();
  const schedules = getBundledSchedulesForCountry(countryCode);
  const reachability = await Promise.all([...new Set(schedules.map((schedule) => schedule.sourceUrl))].map(async (url) => {
    try {
      const response = await fetch(url, { method: "HEAD", signal: AbortSignal.timeout(2_500), next: { revalidate: 300 } });
      return response.ok;
    } catch {
      return false;
    }
  }));
  const allReachable = reachability.length > 0 && reachability.every(Boolean);
  return NextResponse.json({
    countryCode,
    sourceStatus: allReachable ? "live_verified_snapshot" : schedules.length ? "bundled_fallback" : "unavailable",
    message: allReachable ? "Official sources are reachable. Calculations use the saved releases." : schedules.length ? "Some official sources could not be reached. Calculations use the saved releases." : "Price comparison unavailable for this country.",
    schedules,
  });
}
