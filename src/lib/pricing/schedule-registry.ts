import cmsMpfsSnapshot from "@/data/cms-mpfs.json";
import cmsClfsSnapshot from "@/data/cms-clfs.json";
import verifiedIntlSnapshots from "@/data/verified-intl-schedules.json";
import type { PricingScheduleSnapshot } from "@/types/marrow";

const BUNDLED_SCHEDULES: PricingScheduleSnapshot[] = [
  cmsMpfsSnapshot as PricingScheduleSnapshot,
  cmsClfsSnapshot as PricingScheduleSnapshot,
  ...(verifiedIntlSnapshots as PricingScheduleSnapshot[]),
];

// Keyed by `${countryCode}:${scheduleId}:${releaseId}`
const scheduleCache = new Map<string, PricingScheduleSnapshot>();

for (const s of BUNDLED_SCHEDULES) {
  scheduleCache.set(`${s.countryCode}:${s.scheduleId}:${s.releaseId}`, s);
}

export function getBundledSchedulesForCountry(countryCode: string | null): PricingScheduleSnapshot[] {
  if (!countryCode) return [];
  const upper = countryCode.trim().toUpperCase();
  return Array.from(scheduleCache.values()).filter((s) => s.countryCode === upper);
}

export function getAllAvailableSchedules(): PricingScheduleSnapshot[] {
  return Array.from(scheduleCache.values());
}

function validateScheduleSnapshot(candidate: unknown): candidate is PricingScheduleSnapshot {
  if (!candidate || typeof candidate !== "object") return false;
  const s = candidate as Partial<PricingScheduleSnapshot>;
  if (
    typeof s.countryCode !== "string" ||
    typeof s.scheduleId !== "string" ||
    typeof s.releaseId !== "string" ||
    typeof s.currency !== "string" ||
    !Array.isArray(s.rates) ||
    s.rates.length === 0 ||
    s.verifiedFromOfficialRelease !== true
  ) {
    return false;
  }
  return s.rates.every(
    (r) =>
      typeof r.code === "string" &&
      r.code.length > 0 &&
      typeof r.unitRateMinor === "number" &&
      Number.isInteger(r.unitRateMinor) &&
      r.unitRateMinor >= 0 &&
      r.currency === s.currency,
  );
}

function upsertVerifiedSchedules(snapshots: PricingScheduleSnapshot[]): PricingScheduleSnapshot[] {
  const accepted: PricingScheduleSnapshot[] = [];
  for (const snap of snapshots) {
    if (!validateScheduleSnapshot(snap)) continue;
    scheduleCache.set(`${snap.countryCode}:${snap.scheduleId}:${snap.releaseId}`, snap);
    accepted.push(snap);
  }
  return accepted;
}


