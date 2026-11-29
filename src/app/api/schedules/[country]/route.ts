import { NextResponse } from "next/server";
import { getAllAvailableSchedules, getBundledSchedulesForCountry } from "@/lib/pricing/schedule-registry";

export function generateStaticParams() {
  if (process.env.MARROW_STATIC_EXPORT !== "1") return [];
  const countries = new Set(getAllAvailableSchedules().map((schedule) => schedule.countryCode));
  return [...countries].map((country) => ({ country }));
}

export async function GET(
  _req: Request,
  context: { params: Promise<{ country: string }> },
) {
  const { country } = await context.params;
  const countryCode = country.toUpperCase();
  const schedules = getBundledSchedulesForCountry(countryCode);
  if (process.env.MARROW_STATIC_EXPORT === "1") {
    return NextResponse.json({
      countryCode,
      sourceStatus: schedules.length ? "bundled_fallback" : "unavailable",
      message: schedules.length ? "Calculations use dated published rates saved with Marrow." : "Price comparison unavailable for this country.",
      schedules,
    });
  }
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
