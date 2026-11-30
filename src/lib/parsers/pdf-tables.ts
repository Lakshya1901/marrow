import type { InsuranceStatement } from "@/lib/bill-totals";
import type { ClaimDocument, ClaimLineItem } from "@/types/marrow";
import { parseMoneyStringToMinor, parseTextBillToClaimDocument } from "./text-json";

export interface PdfBillSection {
  claim: ClaimDocument;
  statement?: InsuranceStatement;
}

const dollars = /\$([\d,]+\.\d{2})(?!\d)/g;
const providerRow = /^(\d{4})\s+(\d{5}|[A-Z]\d{4}|\d{4}[A-Z]|\(None\))\s+(.+?)\s+(\d+)\s+\$[\d,.]+\s+\$([\d,]+\.\d{2})$/i;
const eobRow = /^(\d{5}|[A-Z]\d{4}|\d{4}[A-Z])(?:-\s*([A-Z0-9]{2}))?\s+(.+?)\s+(In|Out)\s+\$([\d,]+\.\d{2})\s+\$([\d,]+\.\d{2})\s+\$([\d,]+\.\d{2})\s+((?:CO|PR|OA|PI)-\d+)\s+.*?\$([\d,]+\.\d{2})$/i;

export function parsePdfBillSections(text: string, filename: string): PdfBillSection[] {
  const body = text
    .replace(/^\[Page \d+\][^\S\n]*$/gm, "")
    .split(/^\s*(?:(?:ground[- ]truth|developer)\s+)?audit key\b/im)[0];
  const sections = body.split(/\n(?=Test Case \d+\s*:)/i);
  return sections.flatMap((section, index) => {
    const header = /(?:Qty\s+Unit Charge\s+Total Charge|Billed\s+Allowed\s+Plan Paid\s+Adj\s*\/\s*Denial\s+Code\s+EOB Pat\. Resp\.)/i.exec(section);
    if (!header) return [];
    const isEob = /^Billed/i.test(header[0]);
    const rowStart = isEob ? /\n(?=(?:\d{5}|[A-Z]\d{4}|\d{4}[A-Z])[-\s])/i : /\n(?=\d{4}\s+(?:\d{5}|[A-Z]\d{4}|\d{4}[A-Z]|\(None\))\s)/i;
    const table = section.slice(header.index + header[0].length).split(/\n(?=\s*(?:Total(?:s| Billed Charges)\b))/i)[0];
    const dateText = section.match(/\bDate of Service\s*:?\s*(\d{1,2})\/(\d{1,2})\/(\d{4})\b/i);
    const serviceDate = dateText ? `${dateText[3]}-${dateText[1].padStart(2, "0")}-${dateText[2].padStart(2, "0")}` : "";
    const diagnosis = section.match(/\b(?:Primary )?ICD-?10\s*:?\s*([A-Z]\d{2}(?:\.[A-Z0-9]{1,4})?)\b/i)?.[1].toUpperCase();
    const rows = table.split(rowStart).filter((row) => row.trim());
    const lineItems: ClaimLineItem[] = [];
    for (const raw of rows) {
      const row = raw.replace(/\s+/g, " ").trim();
      const eob = isEob ? row.match(eobRow) : null;
      const provider = isEob ? null : row.match(providerRow);
      if (!eob && !provider) continue;
      const lineNumber = lineItems.length + 1;
      const description = eob?.[3] ?? provider![3];
      lineItems.push({
        id: `pdf-row-${lineNumber}`,
        lineNumber,
        cptCode: eob?.[1] ?? (provider![2].startsWith("(") ? "" : provider![2]),
        description,
        modifiers: eob?.[2] ? [eob[2]] : [],
        units: provider ? Number(provider[4]) : 1,
        billedMinor: parseMoneyStringToMinor(eob?.[5] ?? provider![5]),
        allowedMinor: eob ? parseMoneyStringToMinor(eob[6]) : undefined,
        paidMinor: eob ? parseMoneyStringToMinor(eob[7]) : undefined,
        patientRespMinor: eob ? parseMoneyStringToMinor(eob[9]) : undefined,
        serviceDate,
        setting: /lab|panel|assay|blood/i.test(description) ? "laboratory" : "facility",
        diagnosisCodes: diagnosis ? [diagnosis] : [],
        carcCodes: eob ? [eob[8].toUpperCase()] : [],
        rarcCodes: [],
      });
    }
    if (!lineItems.length) return [];

    const base = parseTextBillToClaimDocument(section.split("\n").slice(0, 22).join("\n"), filename, { fromScan: true });
    const billed = lineItems.reduce((sum, line) => sum + line.billedMinor, 0);
    const statedBilled = section.match(/\n\s*Total Billed Charges\s*:?\s*\$([\d,]+\.\d{2})/i)?.[1];
    const eobTotals = isEob ? [...(section.match(/\n\s*Totals\b([\s\S]*?)(?:\n\s*\n|\nProvider Final Statement|$)/i)?.[1] ?? "").matchAll(dollars)] : [];
    const incomplete = rows.length !== lineItems.length ||
      (statedBilled != null && parseMoneyStringToMinor(statedBilled) !== billed) ||
      (eobTotals.length === 5 && parseMoneyStringToMinor(eobTotals[0][1]) !== billed);
    const amountDue = section.match(/(?:Amount Due from Patient(?:\s*\([^)]*\))?|(?:Patient Balance Due|Balance Billed to Patient)(?:\s*\([^)]*\))?)\s*:?\s*\$([\d,]+\.\d{2})/i)?.[1];
    const paid = section.match(/Insurance (?:Plan )?Paid\s*:?\s*[-−]?\$([\d,]+\.\d{2})/i)?.[1];
    const eobShare = lineItems.reduce((sum, line) => sum + (line.patientRespMinor ?? 0), 0);
    const eobPaid = lineItems.reduce((sum, line) => sum + (line.paidMinor ?? 0), 0);
    const matchesEobTotals = eobTotals.length === 5 &&
      parseMoneyStringToMinor(eobTotals[2][1]) === eobPaid && parseMoneyStringToMinor(eobTotals[4][1]) === eobShare;
    const usEvidence = !base.countryCode && /\$/.test(table) &&
      (/\bNPI(?:\s*\/\s*Tax ID)?\s*:?\s*\d{10}\b/i.test(section) || isEob);
    const title = section.match(/^Test Case \d+\s*:\s*([^\n(]+)/i)?.[1].trim() ||
      (isEob ? "Insurance statement" : "Itemized bill");

    return [{
      claim: {
        ...base,
        id: `${base.id}-${index}`,
        title,
        format: "pdf",
        lineItems,
        totalBilledMinor: billed,
        patientResponsibilityMinor: amountDue ? parseMoneyStringToMinor(amountDue) : undefined,
        insurancePaidMinor: paid ? parseMoneyStringToMinor(paid) : isEob && !incomplete && matchesEobTotals ? eobPaid : undefined,
        serviceDateStart: serviceDate,
        serviceDateEnd: serviceDate,
        diagnosisCodes: diagnosis ? [diagnosis] : [],
        rawUnredactedText: section,
        extractionIncomplete: incomplete ? { isIncomplete: true, reason: "Some rows did not reconcile with the printed total.", omittedPagesOrLines: Math.max(1, rows.length - lineItems.length) } : undefined,
        ...(usEvidence && {
          countryCode: "US",
          currency: base.currency === "XXX" ? "USD" as const : base.currency,
          countryResolution: "detected" as const,
          countryEvidence: isEob ? "U.S. remittance code format and dollar amounts" : "U.S. NPI and dollar amounts",
        }),
      },
      statement: isEob && amountDue && !incomplete && matchesEobTotals
        ? { patientShareMinor: eobShare, paidMinor: eobPaid, confirmed: true } : undefined,
    }];
  });
}
