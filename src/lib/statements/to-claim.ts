import { detectFacilityCountry } from "@/lib/pricing/country-detector";
import type { CareSetting, ClaimDocument, ClaimLineItem, CurrencyCode } from "@/types/marrow";
import type { StatementData, StatementLine } from "./types";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export function formatStatementDate(iso: string, style: StatementData["dateStyle"]): string {
  const [year, month, day] = iso.split("-");
  return style === "us" ? `${month}/${day}/${year}` : `${Number(day)} ${MONTHS[Number(month) - 1]} ${year}`;
}

/** Parses MM/DD/YYYY or "14 Oct 2026" into YYYY-MM-DD. */
export function parseStatementDate(text: string): string | null {
  const us = text.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  if (us) return `${us[3]}-${us[1]}-${us[2]}`;
  const dm = text.match(/^(\d{1,2}) ([A-Z][a-z]{2}) (\d{4})$/);
  if (dm) {
    const month = MONTHS.indexOf(dm[2]);
    if (month >= 0) return `${dm[3]}-${String(month + 1).padStart(2, "0")}-${dm[1].padStart(2, "0")}`;
  }
  return null;
}

export function formatStatementMoney(minor: number): string {
  const sign = minor < 0 ? "-" : "";
  const abs = Math.abs(minor);
  return `${sign}$${Math.floor(abs / 100).toLocaleString("en-US")}.${String(abs % 100).padStart(2, "0")}`;
}

/** One rule for both the in-app example and the PDF parser, so benchmarks match. */
export function inferStatementSetting(description: string, rev?: string): CareSetting {
  if (/\b(lab|panel|assay|blood|urinalysis)\b/i.test(description) || rev === "0300" || rev === "0302" || rev === "0305") return "laboratory";
  if (/\b(office|clinic|consultation)\b/i.test(description)) return "non_facility";
  return "facility";
}

export function lineDiagnoses(line: StatementLine, visitDx: string[]): string[] {
  return line.dx ?? visitDx;
}

export function statementTotals(data: StatementData) {
  const lines = data.visits.flatMap((visit) => visit.lines);
  const sum = (pick: (line: StatementLine) => number | undefined) => lines.reduce((total, line) => total + (pick(line) ?? 0), 0);
  return {
    charges: sum((line) => line.charge),
    paid: sum((line) => line.paid),
    adjustments: sum((line) => line.adjustment),
    patient: sum((line) => line.patient),
  };
}

export function statementToClaim(data: StatementData, overrides: Partial<ClaimDocument> = {}): ClaimDocument {
  let lineNumber = 0;
  const lineItems: ClaimLineItem[] = data.visits.flatMap((visit) => visit.lines.map((line): ClaimLineItem => {
    lineNumber += 1;
    return {
      id: `${data.id}-line-${lineNumber}`,
      lineNumber,
      cptCode: line.code ?? "",
      description: line.description,
      modifiers: line.modifier ? [line.modifier] : [],
      units: line.qty,
      billedMinor: line.charge,
      paidMinor: line.paid,
      patientRespMinor: line.patient,
      serviceDate: visit.date,
      setting: inferStatementSetting(line.description, line.rev),
      diagnosisCodes: lineDiagnoses(line, visit.dx),
      carcCodes: (line.remarks ?? []).filter((code) => /^(?:CO|PR|OA|PI)-\d+$/.test(code)),
      rarcCodes: (line.remarks ?? []).filter((code) => /^(?:N|M|MA)\d+$/.test(code)),
    };
  }));
  const totals = statementTotals(data);
  const facility = {
    name: data.facility.name,
    street: data.facility.street,
    city: data.facility.city,
    regionOrState: data.facility.region,
    postalCode: data.facility.postal,
  };
  const detected = detectFacilityCountry(facility);
  const dates = data.visits.map((visit) => visit.date).sort();
  return {
    id: data.id,
    title: "Itemized patient statement",
    format: "pdf",
    currency: data.currency as CurrencyCode,
    totalBilledMinor: totals.charges,
    patientResponsibilityMinor: totals.patient,
    insurancePaidMinor: data.amountColumns === "medicare" ? undefined : totals.paid,
    serviceDateStart: dates[0],
    serviceDateEnd: dates[dates.length - 1],
    facility,
    countryCode: detected.countryCode,
    countryResolution: detected.resolution,
    countryEvidence: detected.evidence,
    patient: {
      fullName: data.patient.name,
      dateOfBirth: data.patient.dateOfBirth,
      streetAddress: `${data.patient.street}, ${data.patient.cityLine}`,
      memberId: data.patient.memberId,
      policyId: data.patient.groupId,
      accountNumber: data.accountNumber,
    },
    payer: data.payer ? { name: data.payer.name, claimNumber: data.payer.claimNumber } : undefined,
    diagnosisCodes: [],
    policyClauseIds: [],
    lineItems,
    ...overrides,
  };
}
