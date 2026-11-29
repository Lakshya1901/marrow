import { findCountryByCodeOrAlias } from "@/lib/pricing/countries";
import type { CountryResolutionMode, FacilityLocation } from "@/types/marrow";

const US_STATE_CODES = new Set([
  "AL","AK","AZ","AR","CA","CO","CT","DE","FL","GA","HI","ID","IL","IN","IA",
  "KS","KY","LA","ME","MD","MA","MI","MN","MS","MO","MT","NE","NV","NH","NJ",
  "NM","NY","NC","ND","OH","OK","OR","PA","RI","SC","SD","TN","TX","UT","VT",
  "VA","WA","WV","WI","WY","DC",
]);

const AU_STATE_CODES = new Set(["NSW", "VIC", "QLD", "WA", "SA", "TAS", "ACT", "NT"]);
const CA_PROVINCE_CODES = new Set(["ON", "QC", "BC", "AB", "MB", "SK", "NS", "NB", "NL", "PE", "YT", "NT", "NU"]);

export interface CountryDetectionResult {
  countryCode: string | null;
  resolution: CountryResolutionMode;
  evidence: string;
  ambiguousCandidates?: string[];
}

/**
 * REQ-10.5 & 10.6:
 * Identify the country of service on-device ONLY from an explicit service-country field
 * or an unambiguous treating-facility address.
 * Patient home address, insurer mailing address, browser locale, and currency symbol alone
 * are NEVER sufficient evidence.
 */
export function detectFacilityCountry(facility: FacilityLocation | undefined): CountryDetectionResult {
  if (!facility) {
    return {
      countryCode: null,
      resolution: "unselected",
      evidence: "No treating facility address or service country found on bill.",
    };
  }

  const candidates = new Set<string>();
  const evidenceParts: string[] = [];

  if (facility.explicitServiceCountry) {
    const match = findCountryByCodeOrAlias(facility.explicitServiceCountry);
    if (match) {
      candidates.add(match.code);
      evidenceParts.push(`Explicit service-country field (${match.name})`);
    }
  }

  if (facility.countryCode) {
    const match = findCountryByCodeOrAlias(facility.countryCode);
    if (match) {
      candidates.add(match.code);
      evidenceParts.push(`Treating facility country (${match.name})`);
    }
  }

  // Infer from unambiguous treating-facility address components only if city/street/region/postal align
  const region = facility.regionOrState?.trim().toUpperCase();
  const postal = facility.postalCode?.trim();
  const hasFacilityAddress = Boolean(facility.street || facility.city || facility.postalCode);

  if (candidates.size === 0 && hasFacilityAddress && region) {
    if (US_STATE_CODES.has(region) && (!postal || /^\d{5}(?:-\d{4})?$/.test(postal))) {
      candidates.add("US");
      evidenceParts.push(`Treating facility U.S. state & ZIP (${region}${postal ? ` ${postal}` : ""})`);
    }
    if (AU_STATE_CODES.has(region) && (!postal || /^\d{4}$/.test(postal))) {
      candidates.add("AU");
      evidenceParts.push(`Treating facility Australian state (${region})`);
    }
    if (CA_PROVINCE_CODES.has(region) && (!postal || /^[A-Z]\d[A-Z]\s?\d[A-Z]\d$/i.test(postal))) {
      candidates.add("CA");
      evidenceParts.push(`Treating facility Canadian province (${region})`);
    }
  }

  if (candidates.size === 1) {
    const code = Array.from(candidates)[0];
    return {
      countryCode: code,
      resolution: "detected",
      evidence: `Detected from bill: ${evidenceParts.join("; ")}`,
    };
  }

  if (candidates.size > 1) {
    return {
      countryCode: null,
      resolution: "ambiguous",
      evidence: `Conflicting treating-facility country evidence (${Array.from(candidates).join(", ")}). Select Country of care manually.`,
      ambiguousCandidates: Array.from(candidates),
    };
  }

  return {
    countryCode: null,
    resolution: "unselected",
    evidence: "Treating facility location is absent or inconclusive; select Country of care to match official rates.",
  };
}
