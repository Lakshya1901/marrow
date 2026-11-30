/**
 * A fictional patient statement, described once and used in three places:
 * the in-app examples, the downloadable sample PDFs, and the tests that check
 * an uploaded PDF produces the same review as the in-app example.
 */
export interface StatementLine {
  /** Revenue code (US hospital statements). */
  rev?: string;
  /** CPT, HCPCS or national schedule item code. Empty for room, pharmacy or supply rows. */
  code?: string;
  modifier?: string;
  description: string;
  qty: number;
  /** Amounts are integer minor units (cents). */
  charge: number;
  paid?: number;
  adjustment?: number;
  patient?: number;
  /** Overrides the visit's diagnosis codes. */
  dx?: string[];
  /** Remittance codes printed in the remarks column, e.g. CO-50 or N115. */
  remarks?: string[];
}

export interface StatementVisit {
  date: string; // YYYY-MM-DD
  label: string;
  dx: string[];
  lines: StatementLine[];
}

export interface EobLine {
  date: string;
  code: string;
  description: string;
  billed: number;
  allowed: number;
  paid: number;
  remarks?: string[];
  owed: number;
}

export interface StatementData {
  id: string;
  country: "US" | "AU";
  currency: "USD" | "AUD";
  /** "us" prints MM/DD/YYYY, "day-month" prints 14 Oct 2026. */
  dateStyle: "us" | "day-month";
  facility: {
    name: string;
    street: string;
    city: string;
    region: string;
    postal: string;
    phone: string;
    website: string;
    taxLabel: string;
  };
  patient: {
    name: string;
    dateOfBirth: string;
    street: string;
    cityLine: string;
    memberId?: string;
    groupId?: string;
  };
  payer?: { name: string; claimNumber: string };
  statementDate: string;
  dueDate: string;
  accountNumber: string;
  /** Column labels for the three amount columns after Charges, when the layout differs. */
  amountColumns?: "insurance" | "medicare";
  visits: StatementVisit[];
  eob?: {
    payerName: string;
    payerAddress: string;
    claimNumber: string;
    processedDate: string;
    lines: EobLine[];
  };
}
