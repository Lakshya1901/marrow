import { jsPDF } from "jspdf";
import { PERSISTENT_DISCLAIMER, type PacketKind } from "./markdown";
import type { AuditReport, ClaimDocument } from "@/types/marrow";

const letterTitles: Record<PacketKind, string> = {
  hospital_dispute: "Request to review my bill",
  insurance_claim: "Insurance claim cover letter",
  insurer_appeal: "Request to review my claim",
  state_regulator: "Request for help with my claim",
};

function formatCharge(amount: number, currency: string): string {
  if (!/^[A-Z]{3}$/.test(currency) || currency === "XXX") {
    return `${(amount / 100).toFixed(2)} (currency unclear)`;
  }
  const formatter = new Intl.NumberFormat("en-US", {
    style: "currency",
    currency,
    currencyDisplay: "code",
  });
  return formatter.format(amount / 10 ** (formatter.resolvedOptions().maximumFractionDigits ?? 2));
}

export function buildPacketPdfBytes(
  kind: PacketKind,
  doc: ClaimDocument,
  report: AuditReport,
  message?: string,
  evidenceLineIds?: string[],
): Uint8Array {
  const pdf = new jsPDF({ orientation: "portrait", unit: "pt", format: "letter" });
  const width = pdf.internal.pageSize.getWidth();
  const height = pdf.internal.pageSize.getHeight();
  const margin = 54;
  const contentWidth = width - 2 * margin;
  let y = 0;

  function startPage() {
    pdf.setFillColor(247, 243, 234);
    pdf.rect(0, 0, width, height, "F");
    pdf.setDrawColor(203, 188, 168);
    pdf.line(margin, height - 64, width - margin, height - 64);
    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(9);
    pdf.setTextColor(101, 87, 71);
    pdf.text(PERSISTENT_DISCLAIMER, margin, height - 45);
    pdf.text(String(pdf.getNumberOfPages()), width - margin, height - 45, { align: "right" });
    y = 61;
  }

  function ensureSpace(points: number) {
    if (y + points <= height - 75) return;
    pdf.addPage();
    startPage();
  }

  function paragraph(text: string, size = 12, bold = false) {
    const style = bold ? "bold" : "normal";
    for (const part of text.split(/\r?\n/)) {
      pdf.setFont("helvetica", style);
      pdf.setFontSize(size);
      const lines = pdf.splitTextToSize(part.replace(/[^\S\r\n]/g, " "), contentWidth) as string[];
      for (const line of lines.length ? lines : [""]) {
        const lineHeight = line ? size + 5 : 8;
        ensureSpace(lineHeight);
        pdf.setFont("helvetica", style);
        pdf.setFontSize(size);
        pdf.setTextColor(48, 39, 30);
        if (line) pdf.text(line, margin, y);
        y += lineHeight;
      }
    }
  }

  startPage();
  const regulatorUnavailable = kind === "state_regulator" && report.countryCode !== "US";
  pdf.setFont("times", "normal");
  pdf.setFontSize(26);
  pdf.setTextColor(48, 39, 30);
  pdf.text(regulatorUnavailable ? "Where to ask for a review" : letterTitles[kind], margin, y + 10);
  y += 36;

  if (regulatorUnavailable) {
    paragraph("Marrow does not have a verified insurance regulator for this location. You can start by contacting the provider's billing office.");
  } else {
    const recipient = {
      hospital_dispute: doc.facility?.name || "Billing office",
      insurance_claim: doc.payer?.name || "Insurance claims team",
      insurer_appeal: doc.payer?.name || "Insurance appeals team",
      state_regulator: "State insurance department",
    }[kind];
    paragraph(`To: ${recipient}`, 11, true);
    const dates = [...new Set([doc.serviceDateStart, doc.serviceDateEnd].filter(Boolean))];
    if (dates.length) paragraph(`Date of care: ${dates.join(" to ")}`, 11);
    if (kind !== "hospital_dispute" && doc.payer?.claimNumber) {
      paragraph(`Claim number: ${doc.payer.claimNumber}`, 11);
    }
    y += 14;
    paragraph(message?.trim() || (kind === "insurance_claim"
      ? "Please review the attached itemized bill for reimbursement under my plan."
      : "Please review this bill and send me a written explanation. If a charge was entered in error, please send me a corrected statement."));
    if (kind === "insurance_claim" || kind === "insurer_appeal") {
      y += 10;
      paragraph("Documents to prepare", 11, true);
      paragraph(kind === "insurance_claim"
        ? "Signed insurer claim form, original itemized bill and proof of payment if requested. Add your member ID to the insurer’s form."
        : "Denial notice or explanation of benefits and any supporting records requested in the insurer’s filing instructions.", 11);
      paragraph("Use your insurer’s official portal or the address on its form. Keep the confirmation for your records.", 11);
    }
  }

  if (doc.extractionIncomplete?.isIncomplete) {
    y += 8;
    paragraph("This letter covers the part of the bill that Marrow could read.", 11);
  }

  const evidenceIds = new Set(evidenceLineIds ?? report.flags.flatMap((flag) => flag.affectedLineIds));
  const lines = doc.lineItems.filter((line) => evidenceIds.has(line.id));
  if (lines.length) {
    y += 18;
    ensureSpace(50);
    pdf.setDrawColor(203, 188, 168);
    pdf.line(margin, y - 17, width - margin, y - 17);
    paragraph(kind === "insurance_claim" ? "Itemized charges" : "Charges to review", 12, true);
    for (const line of lines) {
      const codes = [line.cptCode, ...line.carcCodes].filter(Boolean).join(", ");
      const amount = formatCharge(line.billedMinor, doc.currency);
      const share = line.patientRespMinor == null ? "" : `  |  Your share ${formatCharge(line.patientRespMinor, doc.currency)}`;
      paragraph(`Line ${line.lineNumber}: ${line.description || "Billed service"}`, 11, true);
      paragraph(`${amount} billed${share}${codes ? `  |  Codes ${codes}` : ""}`, 11);
    }
  }

  const scheduleIds = new Set(report.lineComparisons
    .filter((line) => evidenceIds.has(line.lineId))
    .map((line) => line.benchmark.scheduleId));
  const sources = report.scheduleProvenance.filter((source) => scheduleIds.has(source.scheduleId));
  if (sources.length) {
    y += 10;
    ensureSpace(34);
    paragraph("Price references", 11, true);
    for (const source of sources) {
      paragraph(`${source.scheduleName} (${source.releaseId})`, 10);
      paragraph(source.sourceUrl, 9);
    }
  }

  return new Uint8Array(pdf.output("arraybuffer"));
}

export function triggerFileDownload(filename: string, content: string | Uint8Array, mimeType: string): void {
  if (typeof window === "undefined") return;
  const blobPart: BlobPart =
    typeof content === "string"
      ? content
      : new Uint8Array(content).buffer;
  const blob = new Blob([blobPart], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
