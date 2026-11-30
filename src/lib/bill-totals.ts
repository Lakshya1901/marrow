import type { ClaimDocument } from "@/types/marrow";

export interface InsuranceStatement {
  patientShareMinor: number | null;
  paidMinor: number | null;
  confirmed: boolean;
}

export function formatBillAmount(amount: number, currency: string): string {
  if (currency === "XXX" || !/^[A-Z]{3}$/.test(currency)) return `${(amount / 100).toFixed(2)} (currency unclear)`;
  const formatter = new Intl.NumberFormat("en-US", { style: "currency", currency });
  return formatter.format(amount / 10 ** (formatter.resolvedOptions().maximumFractionDigits ?? 2));
}

export function parseStatementAmount(value: string, currency: string): number | null {
  const decimals = new Intl.NumberFormat("en-US", { style: "currency", currency: /^[A-Z]{3}$/.test(currency) ? currency : "XXX" })
    .resolvedOptions().maximumFractionDigits ?? 2;
  const parts = value.trim().match(/^(\d+|\d{1,3}(?:,\d{3})+)(?:\.(\d+))?$/);
  if (!parts || (parts[2]?.length ?? 0) > decimals) return null;
  const amount = Number(parts[1].replaceAll(",", "") + (parts[2] ?? "").padEnd(decimals, "0"));
  return Number.isSafeInteger(amount) ? amount : null;
}

export function getInsurancePaid(claim: ClaimDocument): number | null {
  if (claim.insurancePaidMinor != null) return claim.insurancePaidMinor;
  if (!claim.lineItems.length || claim.lineItems.some((line) => line.paidMinor == null)) return null;
  return claim.lineItems.reduce((sum, line) => sum + (line.paidMinor ?? 0), 0);
}
