import { detectFacilityCountry } from "@/lib/pricing/country-detector";
import { inferStatementSetting, parseStatementDate } from "@/lib/statements/to-claim";
import type { InsuranceStatement } from "@/lib/bill-totals";
import type { ClaimDocument, ClaimLineItem, CurrencyCode } from "@/types/marrow";

/**
 * Reads the itemized patient statement layout most US hospitals use (date, revenue code,
 * CPT/HCPCS, description, diagnosis, quantity, then charge, insurance paid, adjustment and
 * patient columns) and the matching explanation-of-benefits layout. It also accepts
 * schedule item codes and "14 Oct 2026" dates for non-US statements.
 */

const DATE = String.raw`\d{2}\/\d{2}\/\d{4}|\d{1,2} [A-Z][a-z]{2} \d{4}`;
const MONEY = String.raw`-?\$[\d,]+\.\d{2}`;
const DX = String.raw`[A-TV-Z]\d{2}(?:\.[A-Z0-9]{1,4})?`;
const REMARK = String.raw`(?:CO|PR|OA|PI)-\d{1,3}|MA\d{1,4}|[NM]\d{1,4}`;

const statementRow = new RegExp(
  String.raw`^(?<date>${DATE})\s+(?:(?<rev>\d{4})\s+)?(?:(?<code>[A-Z]?\d{1,5}[A-Z]?)(?:-(?<mod>[A-Z0-9]{2}))?\s+)?` +
  String.raw`(?<desc>.+?)\s+(?:(?<dx>${DX}(?:,\s*${DX})*)\s+)?(?<qty>\d{1,3})\s+(?<amounts>${MONEY}(?:\s+${MONEY}){0,3})` +
  String.raw`(?:\s+(?<remarks>(?:${REMARK})(?:\s+(?:${REMARK}))*))?$`,
);
const eobRow = new RegExp(
  String.raw`^(?<date>${DATE})\s+(?<code>[A-Z]?\d{1,5}[A-Z]?)\s+(?<desc>.+?)\s+(?<billed>${MONEY})\s+(?<allowed>${MONEY})\s+(?<paid>${MONEY})` +
  String.raw`\s+(?:(?<remarks>(?:${REMARK})(?:\s+(?:${REMARK}))*)\s+)?(?<owed>${MONEY})$`,
);

const LABELS = [
  "Patient", "Date of Birth", "Account Number", "Statement Date", "Due Date", "Insurance", "Member ID",
  "Group Number", "Claim Number", "Member", "Processed", "Plan",
];
const labelPattern = LABELS.map((label) => label.replace(/ /g, "\\s+")).join("|");

function money(text: string): number {
  const negative = text.startsWith("-");
  const [whole, cents] = text.replace(/[-$,]/g, "").split(".");
  const value = Number(whole) * 100 + Number(cents);
  return negative ? -value : value;
}

/** Undo common OCR slips so a photographed statement reads like a digital one. */
export function normalizeStatementText(text: string): string[] {
  return text
    .split(/\r?\n/)
    .map((line) => line
      .replace(/[§]/g, "$")
      .replace(/(^|\s)S(?=[\d,]+\.\d{2}\b)/g, "$1$")
      .replace(/\$\s+(?=\d)/g, "$")
      .replace(/(\d),(?=\d{2}\b(?!\d))/g, "$1.")
      .replace(/[|]/g, " ")
      .replace(/\s+/g, " ")
      .trim())
    .filter((line) => line && !/^\[Page \d+\]$/.test(line));
}

function field(text: string, label: string): string | undefined {
  const re = new RegExp(String.raw`(?:^|\s)${label.replace(/ /g, "\\s+")}:\s*(.+?)(?=\s+(?:${labelPattern}):|$)`, "im");
  return text.match(re)?.[1]?.trim();
}

/** Logos are often printed as initials just before the name, e.g. "RR Riverbend Regional". */
function withoutLogoInitials(line: string): string {
  const match = line.match(/^([A-Z]{1,3})\s+(.+)$/);
  if (!match) return line;
  const initials = match[2].split(/\s+/).filter((word) => /^[A-Z]/.test(word)).map((word) => word[0]).join("");
  return initials.startsWith(match[1]) ? match[2] : line;
}

function facilityFrom(lines: string[]) {
  const head = [withoutLogoInitials(lines[0] ?? ""), ...lines.slice(1, 10)];
  for (let index = 1; index < head.length; index += 1) {
    const us = head[index].match(/^(.+),\s*([A-Z]{2})\s+(\d{5})(?:-\d{4})?$/);
    const au = head[index].match(/^(.+?)\s+(NSW|VIC|QLD|SA|TAS|ACT|NT|WA)\s+(\d{4})$/);
    const match = us ?? au;
    if (match) {
      return {
        name: head[0],
        street: index >= 2 ? head[index - 1] : undefined,
        city: match[1].trim(),
        regionOrState: match[2],
        postalCode: match[3],
      };
    }
  }
  return { name: head[0] };
}

export interface StatementParseResult {
  claim: ClaimDocument;
  statement?: InsuranceStatement;
}

export function parseStatementText(text: string, filename: string): StatementParseResult | null {
  const lines = normalizeStatementText(text);
  const joined = lines.join("\n");
  const isEob = /explanation of benefits/i.test(joined) && /not a bill/i.test(joined);
  const facility = facilityFrom(lines);
  const detected = detectFacilityCountry(facility);
  const currencyMatch = joined.match(/\bAll amounts in ([A-Z]{3})\b/);
  const currency = (currencyMatch?.[1] ?? (detected.countryCode === "US" ? "USD" : "XXX")) as CurrencyCode;
  const lineItems: ClaimLineItem[] = [];
  let unreadRows = 0;

  for (const line of lines) {
    const startsWithDate = new RegExp(`^(?:${DATE})\\s`).test(line);
    if (!startsWithDate || !/\$[\d,]+\.\d{2}/.test(line)) continue;
    const lineNumber = lineItems.length + 1;
    if (isEob) {
      const row = line.match(eobRow)?.groups;
      const date = row && parseStatementDate(row.date);
      if (!row || !date) { unreadRows += 1; continue; }
      const remarks = row.remarks?.split(" ") ?? [];
      lineItems.push({
        id: `eob-line-${lineNumber}`,
        lineNumber,
        cptCode: row.code,
        description: row.desc,
        modifiers: [],
        units: 1,
        billedMinor: money(row.billed),
        allowedMinor: money(row.allowed),
        paidMinor: money(row.paid),
        patientRespMinor: money(row.owed),
        serviceDate: date,
        setting: inferStatementSetting(row.desc),
        diagnosisCodes: [],
        carcCodes: remarks.filter((code) => code.includes("-")),
        rarcCodes: remarks.filter((code) => !code.includes("-")),
      });
      continue;
    }
    const row = line.match(statementRow)?.groups;
    const date = row && parseStatementDate(row.date);
    if (!row || !date || (!row.rev && !row.code)) { unreadRows += 1; continue; }
    const amounts = row.amounts.split(" ").map(money);
    const [charge] = amounts;
    const paid = amounts.length >= 3 ? amounts[1] : undefined;
    const patient = amounts.length >= 2 ? amounts[amounts.length - 1] : undefined;
    const remarks = row.remarks?.split(" ") ?? [];
    lineItems.push({
      id: `statement-line-${lineNumber}`,
      lineNumber,
      cptCode: row.code ?? "",
      description: row.desc,
      modifiers: row.mod ? [row.mod] : [],
      units: Number(row.qty),
      billedMinor: charge,
      paidMinor: paid,
      patientRespMinor: patient,
      serviceDate: date,
      setting: inferStatementSetting(row.desc, row.rev),
      diagnosisCodes: row.dx ? row.dx.split(/,\s*/) : [],
      carcCodes: remarks.filter((code) => code.includes("-")),
      rarcCodes: remarks.filter((code) => !code.includes("-")),
    });
  }

  if (!lineItems.length) return null;

  const total = (pattern: RegExp) => {
    const match = joined.match(pattern);
    return match ? Math.abs(money(match[1])) : undefined;
  };
  const billed = lineItems.reduce((sum, line) => sum + line.billedMinor, 0);
  const printedCharges = total(/^Total Charges\s+(-?\$[\d,]+\.\d{2})$/im);
  const balance = total(/^(?:Patient Balance Due|Balance Due|Total You Owe)\s+(-?\$[\d,]+\.\d{2})$/im);
  const insurancePaid = total(/^(?:Insurance Payments|Total Plan Paid)\s+(-?\$[\d,]+\.\d{2})$/im);
  const owed = lineItems.reduce((sum, line) => sum + (line.patientRespMinor ?? 0), 0);
  const paidSum = lineItems.reduce((sum, line) => sum + (line.paidMinor ?? 0), 0);
  const reconciles = (printedCharges == null || printedCharges === billed) && unreadRows === 0;
  const dates = lineItems.map((line) => line.serviceDate).sort();
  const dob = field(joined, "Date of Birth");
  const payerName = field(joined, isEob ? "Plan" : "Insurance");

  const claim: ClaimDocument = {
    id: `statement-${filename.replace(/[^a-z0-9]+/gi, "-").toLowerCase()}`,
    title: isEob ? "Explanation of benefits" : "Itemized patient statement",
    format: "pdf",
    currency,
    totalBilledMinor: billed,
    patientResponsibilityMinor: balance,
    insurancePaidMinor: insurancePaid,
    serviceDateStart: dates[0],
    serviceDateEnd: dates[dates.length - 1],
    facility,
    countryCode: detected.countryCode,
    countryResolution: detected.resolution,
    countryEvidence: detected.evidence,
    patient: {
      fullName: field(joined, isEob ? "Member" : "Patient"),
      dateOfBirth: dob ? parseStatementDate(dob) ?? dob : undefined,
      memberId: field(joined, "Member ID"),
      policyId: field(joined, "Group Number"),
      accountNumber: field(joined, "Account Number"),
    },
    payer: payerName ? { name: payerName, claimNumber: field(joined, "Claim Number") } : undefined,
    diagnosisCodes: [],
    policyClauseIds: [],
    lineItems,
    rawUnredactedText: text,
    extractionIncomplete: reconciles ? undefined : {
      isIncomplete: true,
      reason: "Some rows could not be read or did not add up to the printed total.",
      omittedPagesOrLines: Math.max(1, unreadRows),
    },
  };

  return {
    claim,
    statement: isEob && reconciles ? { patientShareMinor: owed, paidMinor: paidSum, confirmed: true } : undefined,
  };
}
