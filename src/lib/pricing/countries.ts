import isoCountries from "@/data/iso3166-countries.json";
import type { CountryCatalogEntry, PricingStatus } from "@/types/marrow";

interface RawIsoCountry {
  code: string;
  name: string;
  aliases: string[];
}

export interface CountryPricingMetadata {
  pricingScopeLabel: string;
  status: PricingStatus;
  currency?: string;
  requiresDetailPrompt?: string;
}

/**
 * Coverage metadata starts conservative: only schedules verified with real
 * fetched public releases are marked `active` (or `requires_scheme`).
 * `schedule-registry.ts` dynamically updates verified status when online/verified releases load.
 */
const DEFAULT_COUNTRY_PRICING: Record<string, CountryPricingMetadata> = {
  US: {
    pricingScopeLabel: "Medicare MPFS & CLFS allowances (USD)",
    status: "active",
    currency: "USD",
  },
  AU: {
    pricingScopeLabel: "Medicare Benefits Schedule (MBS) item fees (AUD)",
    status: "active",
    currency: "AUD",
  },
  BE: {
    pricingScopeLabel: "Bill review only (INAMI tariff requires tier verification)",
    status: "bill_review_only",
    currency: "EUR",
    requiresDetailPrompt: "Specify INAMI convention status / consultation category",
  },
  CA: {
    pricingScopeLabel: "Ontario · OHIP physician services (CAD)",
    status: "requires_scheme",
    currency: "CAD",
    requiresDetailPrompt: "Confirm province/territory of care (only Ontario OHIP is scoped)",
  },
  FR: {
    pricingScopeLabel: "Bill review only (Assurance Maladie CCAM tariffs pending verification)",
    status: "bill_review_only",
    currency: "EUR",
  },
  IN: {
    pricingScopeLabel: "Bill review only (CGHS requires city tier, facility & ward verification)",
    status: "bill_review_only",
    currency: "INR",
    requiresDetailPrompt: "Confirm CGHS eligibility, city tier (X/Y/Z), and ward entitlement",
  },
  NZ: {
    pricingScopeLabel: "Bill review only (ACC injury contributions pending verification)",
    status: "bill_review_only",
    currency: "NZD",
    requiresDetailPrompt: "Confirm ACC injury claim eligibility and provider class",
  },
  SG: {
    pricingScopeLabel: "MOH private-sector surgeon fee ranges (SGD)",
    status: "requires_scheme",
    currency: "SGD",
    requiresDetailPrompt: "Confirm billed fee component (Surgeon, Anaesthetist, or Hospital)",
  },
  GB: {
    pricingScopeLabel: "Bill review only (NHS England secondary care pending verification)",
    status: "bill_review_only",
    currency: "GBP",
    requiresDetailPrompt: "Confirm NHS England secondary-care commissioner/provider activity",
  },
};

export function normalizeCountrySearchText(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function getCountryCatalog(
  overrides?: Record<string, Partial<CountryPricingMetadata>>,
): CountryCatalogEntry[] {
  const seen = new Set<string>();
  const catalog: CountryCatalogEntry[] = [];

  for (const raw of isoCountries as RawIsoCountry[]) {
    if (seen.has(raw.code)) continue;
    seen.add(raw.code);

    const baseMeta = DEFAULT_COUNTRY_PRICING[raw.code];
    const override = overrides?.[raw.code];
    const status: PricingStatus = override?.status ?? baseMeta?.status ?? "bill_review_only";
    const pricingScopeLabel =
      override?.pricingScopeLabel ??
      baseMeta?.pricingScopeLabel ??
      "Bill review only";

    catalog.push({
      code: raw.code,
      name: raw.name,
      aliases: raw.aliases,
      pricingScopeLabel,
      status,
      currency: override?.currency ?? baseMeta?.currency,
      requiresDetailPrompt: override?.requiresDetailPrompt ?? baseMeta?.requiresDetailPrompt,
    });
  }

  return catalog;
}

export function searchCountryCatalog(
  query: string,
  catalog: CountryCatalogEntry[] = getCountryCatalog(),
): CountryCatalogEntry[] {
  const normalizedQuery = normalizeCountrySearchText(query);
  if (!normalizedQuery) return catalog;

  const exactCodeMatches: CountryCatalogEntry[] = [];
  const prefixMatches: CountryCatalogEntry[] = [];
  const substringMatches: CountryCatalogEntry[] = [];

  for (const entry of catalog) {
    const codeNorm = entry.code.toLowerCase();
    const nameNorm = normalizeCountrySearchText(entry.name);
    const aliasNorms = entry.aliases.map(normalizeCountrySearchText);

    if (codeNorm === normalizedQuery || aliasNorms.includes(normalizedQuery) || nameNorm === normalizedQuery) {
      exactCodeMatches.push(entry);
    } else if (
      nameNorm.startsWith(normalizedQuery) ||
      aliasNorms.some((a) => a.startsWith(normalizedQuery))
    ) {
      prefixMatches.push(entry);
    } else if (
      nameNorm.includes(normalizedQuery) ||
      aliasNorms.some((a) => a.includes(normalizedQuery)) ||
      normalizeCountrySearchText(entry.pricingScopeLabel).includes(normalizedQuery)
    ) {
      substringMatches.push(entry);
    }
  }

  return [...exactCodeMatches, ...prefixMatches, ...substringMatches];
}

export function findCountryByCodeOrAlias(
  input: string,
  catalog: CountryCatalogEntry[] = getCountryCatalog(),
): CountryCatalogEntry | undefined {
  const norm = normalizeCountrySearchText(input);
  if (!norm) return undefined;
  return catalog.find(
    (c) =>
      c.code.toLowerCase() === norm ||
      normalizeCountrySearchText(c.name) === norm ||
      c.aliases.some((a) => normalizeCountrySearchText(a) === norm),
  );
}
