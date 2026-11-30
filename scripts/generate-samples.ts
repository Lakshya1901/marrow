/**
 * Generates the fictional sample bills in public/samples/ and their manifest.
 *
 *   npm run samples
 *
 * Each PDF is drawn from src/data/statements.ts. Expected results in the manifest come from
 * running Marrow's own audit on the same data, and e2e tests check an upload reproduces them.
 * Thumbnails and the photographed copy need `pdftoppm` (poppler-utils) and Playwright's Chromium.
 */
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { jsPDF } from "jspdf";
import carcRarc from "../src/data/carc-rarc.json";
import { ALL_STATEMENTS, beaconDenial, cedarParkClean, harboursideAu, lakeshoreDuplicate, mercyRidgeEr, northgateLabs, riverbendStatement, stBrigidInpatient } from "../src/data/statements";
import { patientChargesToReview, runDeterministicAudit } from "../src/lib/audit/engine";
import { getBundledSchedulesForCountry } from "../src/lib/pricing/schedule-registry";
import { formatStatementDate as fmtDate, formatStatementMoney as fmt, lineDiagnoses, statementToClaim, statementTotals } from "../src/lib/statements/to-claim";
import type { StatementData } from "../src/lib/statements/types";

const OUT = path.resolve("public/samples");
const FOOTER = "Fictional sample for testing Marrow. Not a real bill.";
type Rgb = [number, number, number];
const BRAND: Record<string, Rgb> = {
  [riverbendStatement.id]: [22, 78, 99],
  [lakeshoreDuplicate.id]: [37, 64, 143],
  [northgateLabs.id]: [21, 101, 72],
  [mercyRidgeEr.id]: [140, 36, 48],
  [beaconDenial.id]: [76, 52, 128],
  [cedarParkClean.id]: [88, 105, 40],
  [stBrigidInpatient.id]: [24, 88, 140],
  [harboursideAu.id]: [0, 112, 122],
};
const INK: Rgb = [33, 37, 41];
const MUTED: Rgb = [100, 106, 112];
const remarkText = new Map((carcRarc as Array<{ code: string; officialDescription: string }>).map((entry) => [entry.code, entry.officialDescription]));

function setColor(doc: jsPDF, rgb: Rgb) { doc.setTextColor(rgb[0], rgb[1], rgb[2]); }

function logo(doc: jsPDF, name: string, brand: Rgb) {
  doc.setFillColor(brand[0], brand[1], brand[2]);
  doc.roundedRect(36, 40, 34, 34, 5, 5, "F");
  doc.setFont("helvetica", "bold");
  doc.setFontSize(13);
  doc.setTextColor(255, 255, 255);
  const initials = name.split(/\s+/).filter((word) => /^[A-Z]/.test(word)).slice(0, 2).map((word) => word[0]).join("");
  doc.text(initials, 53, 62, { align: "center" });
}

function letterhead(doc: jsPDF, data: StatementData, brand: Rgb, title: string) {
  doc.setFillColor(brand[0], brand[1], brand[2]);
  doc.rect(0, 0, 612, 6, "F");
  logo(doc, data.facility.name, brand);
  setColor(doc, INK);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(15);
  doc.text(data.facility.name, 80, 50);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.5);
  setColor(doc, MUTED);
  doc.text(data.facility.street, 80, 63);
  doc.text(data.country === "US" ? `${data.facility.city}, ${data.facility.region} ${data.facility.postal}` : `${data.facility.city} ${data.facility.region} ${data.facility.postal}`, 80, 74);
  doc.text(`Phone ${data.facility.phone}   ·   ${data.facility.website}`, 80, 85);
  doc.text(data.facility.taxLabel, 80, 96);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(12);
  doc.setTextColor(brand[0], brand[1], brand[2]);
  doc.text(title, 576, 55, { align: "right" });
}

function footer(doc: jsPDF) {
  const pages = doc.getNumberOfPages();
  for (let page = 1; page <= pages; page += 1) {
    doc.setPage(page);
    doc.setDrawColor(210, 214, 218);
    doc.line(36, 760, 576, 760);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(7);
    setColor(doc, MUTED);
    doc.text(FOOTER, 36, 772);
    doc.text(`Page ${page} of ${pages}`, 576, 772, { align: "right" });
  }
}

interface Column { label: string; width: number; align?: "right" }

function statementColumns(data: StatementData): Column[] {
  if (data.amountColumns === "medicare") {
    return [
      { label: "Date", width: 70 }, { label: "Item", width: 40 }, { label: "Description", width: 210 }, { label: "Qty", width: 30, align: "right" },
      { label: "Fee", width: 62, align: "right" }, { label: "Medicare", width: 64, align: "right" }, { label: "Gap", width: 64, align: "right" },
    ];
  }
  return [
    { label: "Date", width: 46 }, { label: "Rev", width: 24 }, { label: "Code", width: 30 }, { label: "Description", width: 124 },
    { label: "Dx", width: 62 }, { label: "Qty", width: 18, align: "right" }, { label: "Charges", width: 48, align: "right" },
    { label: "Ins Paid", width: 44, align: "right" }, { label: "Adjust", width: 42, align: "right" }, { label: "Patient", width: 48, align: "right" },
    { label: "Remarks", width: 54 },
  ];
}

function drawRow(doc: jsPDF, columns: Column[], cells: string[], y: number) {
  let x = 36;
  cells.forEach((cell, index) => {
    const column = columns[index];
    const indent = column.align !== "right" && columns[index - 1]?.align === "right" ? 8 : 0;
    const maxWidth = column.width - 4 - indent;
    if (cell && doc.getTextWidth(cell) > maxWidth + 0.5) throw new Error(`"${cell}" does not fit the ${column.label} column`);
    if (cell) doc.text(cell, column.align === "right" ? x + column.width - 4 : x + indent, y, column.align === "right" ? { align: "right" } : undefined);
    x += column.width;
  });
}

function tableHeader(doc: jsPDF, columns: Column[], y: number, brand: Rgb) {
  doc.setFillColor(brand[0], brand[1], brand[2]);
  doc.rect(36, y - 10, 540, 15, "F");
  doc.setFont("helvetica", "bold");
  doc.setFontSize(7.2);
  doc.setTextColor(255, 255, 255);
  drawRow(doc, columns, columns.map((column) => column.label), y);
}

function renderStatement(data: StatementData): ArrayBuffer {
  const doc = new jsPDF({ unit: "pt", format: "letter" });
  doc.setProperties({ title: `${data.facility.name} patient statement (fictional sample)`, author: "Marrow sample generator" });
  const brand = BRAND[data.id];
  const totals = statementTotals(data);
  const medicare = data.amountColumns === "medicare";
  letterhead(doc, data, brand, medicare ? "TAX INVOICE / STATEMENT" : "PATIENT STATEMENT");

  // Account summary box on the right.
  doc.setDrawColor(brand[0], brand[1], brand[2]);
  doc.setLineWidth(0.8);
  doc.roundedRect(372, 112, 204, 96, 4, 4);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.5);
  setColor(doc, INK);
  doc.text(`Statement Date: ${fmtDate(data.statementDate, data.dateStyle)}`, 384, 130);
  doc.text(`Account Number: ${data.accountNumber}`, 384, 143);
  doc.text(`Due Date: ${fmtDate(data.dueDate, data.dateStyle)}`, 384, 156);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(8);
  setColor(doc, MUTED);
  doc.text("AMOUNT DUE", 384, 176);
  doc.setFontSize(17);
  doc.setTextColor(brand[0], brand[1], brand[2]);
  doc.text(fmt(totals.patient), 384, 198);

  // Patient and insurance details on the left.
  doc.setFont("helvetica", "bold");
  doc.setFontSize(8);
  setColor(doc, MUTED);
  doc.text("PATIENT AND COVERAGE", 36, 122);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.5);
  setColor(doc, INK);
  const details = [
    `Patient: ${data.patient.name}`,
    `Date of Birth: ${fmtDate(data.patient.dateOfBirth, data.dateStyle)}`,
    ...(data.payer ? [`Insurance: ${data.payer.name}`, `Member ID: ${data.patient.memberId}`, `Group Number: ${data.patient.groupId}`, `Claim Number: ${data.payer.claimNumber}`] : ["Medicare claim lodged electronically by the practice"]),
  ];
  details.forEach((line, index) => doc.text(line, 36, 137 + index * 12.5));

  // Summary of account.
  let y = 232;
  doc.setFont("helvetica", "bold");
  doc.setFontSize(10);
  setColor(doc, INK);
  doc.text("Summary of Account", 36, y);
  y += 15;
  const summary: Array<[string, number, boolean?]> = medicare
    ? [["Total Charges", totals.charges], ["Medicare Benefits", -totals.paid], ["Balance Due", totals.patient, true]]
    : [["Total Charges", totals.charges], ["Insurance Payments", -totals.paid], ["Adjustments", -totals.adjustments], ["Patient Balance Due", totals.patient, true]];
  doc.setFontSize(8.5);
  for (const [label, amount, strong] of summary) {
    doc.setFont("helvetica", strong ? "bold" : "normal");
    if (strong) { doc.setDrawColor(190, 195, 200); doc.line(36, y - 9, 300, y - 9); }
    doc.text(label, 36, y);
    doc.text(fmt(amount), 300, y, { align: "right" });
    y += 12.5;
  }
  if (medicare) {
    doc.setFont("helvetica", "normal");
    setColor(doc, MUTED);
    doc.text(`All amounts in ${data.currency}`, 36, y + 2);
    y += 12;
  }

  // Itemized services.
  y += 16;
  doc.setFont("helvetica", "bold");
  doc.setFontSize(10);
  setColor(doc, INK);
  doc.text(medicare ? "Services" : "Itemized Statement of Services", 36, y);
  y += 16;
  const columns = statementColumns(data);
  tableHeader(doc, columns, y, brand);
  y += 16;
  let zebra = false;
  data.visits.forEach((visit, visitIndex) => {
    if (y > 700) { doc.addPage(); y = 60; tableHeader(doc, columns, y, brand); y += 16; }
    doc.setFont("helvetica", "bold");
    doc.setFontSize(7.4);
    doc.setTextColor(brand[0], brand[1], brand[2]);
    doc.text(`Visit ${visitIndex + 1}   ·   ${visit.label}`, 36, y);
    y += 12;
    for (const line of visit.lines) {
      if (y > 712) { doc.addPage(); y = 60; tableHeader(doc, columns, y, brand); y += 16; }
      if (zebra) { doc.setFillColor(244, 246, 248); doc.rect(36, y - 8.5, 540, 12, "F"); }
      zebra = !zebra;
      doc.setFont("helvetica", "normal");
      doc.setFontSize(7.4);
      setColor(doc, INK);
      const date = fmtDate(visit.date, data.dateStyle);
      const code = line.code ? `${line.code}${line.modifier ? `-${line.modifier}` : ""}` : "";
      const cells = medicare
        ? [date, code, line.description, String(line.qty), fmt(line.charge), fmt(line.paid ?? 0), fmt(line.patient ?? 0)]
        : [date, line.rev ?? "", code, line.description, lineDiagnoses(line, visit.dx).join(", "), String(line.qty), fmt(line.charge), fmt(line.paid ?? 0), fmt(line.adjustment ?? 0), fmt(line.patient ?? 0), (line.remarks ?? []).join(" ")];
      drawRow(doc, columns, cells, y);
      y += 12;
    }
    y += 4;
  });

  // Notes, remark codes and the remit stub.
  const remarks = [...new Set(data.visits.flatMap((visit) => visit.lines.flatMap((line) => line.remarks ?? [])))];
  if (y > 560) { doc.addPage(); y = 60; }
  y += 10;
  doc.setFillColor(246, 247, 249);
  doc.rect(36, y, 540, remarks.length ? 58 + remarks.length * 10 : 52, "F");
  doc.setFont("helvetica", "bold");
  doc.setFontSize(8);
  setColor(doc, INK);
  doc.text("Questions about your bill?", 46, y + 15);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(7.4);
  setColor(doc, MUTED);
  doc.text(`Call our billing office at ${data.facility.phone}, Monday to Friday, 8 am to 5 pm. You may request an itemized bill at any time.`, 46, y + 27);
  doc.text(medicare ? "Payment plans are available. Ask our reception team for details." : "Financial assistance may be available based on household income. Ask for our financial assistance policy.", 46, y + 38);
  remarks.forEach((code, index) => {
    const description = remarkText.get(code) ?? "See your insurer's explanation of benefits.";
    doc.text(`${code}: ${description}`.slice(0, 150), 46, y + 52 + index * 10);
  });

  y = 640;
  doc.setLineDashPattern([3, 3], 0);
  doc.setDrawColor(150, 155, 160);
  doc.line(36, y, 576, y);
  doc.setLineDashPattern([], 0);
  doc.setFontSize(6.8);
  setColor(doc, MUTED);
  doc.text("Please detach and return this portion with your payment.", 36, y + 11);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(8.5);
  setColor(doc, INK);
  doc.text(`Remit to: ${data.facility.name}`, 36, y + 30);
  doc.setFont("helvetica", "normal");
  doc.text(`Billing Office, ${data.facility.street}`, 36, y + 42);
  doc.text(data.country === "US" ? `${data.facility.city}, ${data.facility.region} ${data.facility.postal}` : `${data.facility.city} ${data.facility.region} ${data.facility.postal}`, 36, y + 54);
  doc.text(`Pay online at ${data.facility.website}`, 36, y + 70);
  doc.rect(372, y + 20, 204, 70);
  doc.text(`Account No. ${data.accountNumber}`, 382, y + 34);
  doc.text(`Amount Owed ${fmt(totals.patient)}`, 382, y + 48);
  doc.text("Amount Enclosed  $ ______________", 382, y + 66);
  doc.setFontSize(6.8);
  setColor(doc, MUTED);
  doc.text("Make checks payable to the facility above.", 382, y + 81);
  footer(doc);
  return doc.output("arraybuffer");
}

function renderEob(data: StatementData): ArrayBuffer {
  const eob = data.eob!;
  const doc = new jsPDF({ unit: "pt", format: "letter" });
  doc.setProperties({ title: `${eob.payerName} explanation of benefits (fictional sample)`, author: "Marrow sample generator" });
  const brand: Rgb = [52, 58, 64];
  doc.setFillColor(brand[0], brand[1], brand[2]);
  doc.rect(0, 0, 612, 6, "F");
  logo(doc, eob.payerName, brand);
  setColor(doc, INK);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(15);
  doc.text(eob.payerName, 80, 50);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.5);
  setColor(doc, MUTED);
  doc.text(eob.payerAddress, 80, 63);
  doc.text("Member services (555) 011-0100", 80, 74);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(12);
  setColor(doc, INK);
  doc.text("EXPLANATION OF BENEFITS", 576, 52, { align: "right" });
  doc.setFontSize(9);
  doc.setTextColor(170, 40, 40);
  doc.text("THIS IS NOT A BILL", 576, 66, { align: "right" });

  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.5);
  setColor(doc, INK);
  [
    `Member: ${data.patient.name}`,
    `Member ID: ${data.patient.memberId}`,
    `Group Number: ${data.patient.groupId}`,
    `Plan: ${eob.payerName} PPO`,
  ].forEach((line, index) => doc.text(line, 36, 112 + index * 12.5));
  [
    `Claim Number: ${eob.claimNumber}`,
    `Provider: ${data.facility.name}`,
    `Processed: ${fmtDate(eob.processedDate, data.dateStyle)}`,
  ].forEach((line, index) => doc.text(line, 330, 118 + index * 12.5));

  const columns: Column[] = [
    { label: "Date", width: 50 }, { label: "Code", width: 36 }, { label: "Service", width: 152 }, { label: "Billed", width: 56, align: "right" },
    { label: "Allowed", width: 56, align: "right" }, { label: "Plan Paid", width: 56, align: "right" }, { label: "Remarks", width: 70 }, { label: "You Owe", width: 64, align: "right" },
  ];
  let y = 180;
  tableHeader(doc, columns, y, brand);
  y += 16;
  eob.lines.forEach((line, index) => {
    if (index % 2) { doc.setFillColor(244, 246, 248); doc.rect(36, y - 8.5, 540, 12, "F"); }
    doc.setFont("helvetica", "normal");
    doc.setFontSize(7.4);
    setColor(doc, INK);
    drawRow(doc, columns, [fmtDate(line.date, data.dateStyle), line.code, line.description, fmt(line.billed), fmt(line.allowed), fmt(line.paid), (line.remarks ?? []).join(" "), fmt(line.owed)], y);
    y += 12;
  });
  const sum = (pick: (line: (typeof eob.lines)[number]) => number) => eob.lines.reduce((total, line) => total + pick(line), 0);
  y += 14;
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.5);
  for (const [label, amount, strong] of [["Total Billed", sum((l) => l.billed)], ["Total Plan Paid", sum((l) => l.paid)], ["Total You Owe", sum((l) => l.owed), true]] as Array<[string, number, boolean?]>) {
    doc.setFont("helvetica", strong ? "bold" : "normal");
    doc.text(label, 36, y);
    doc.text(fmt(amount), 300, y, { align: "right" });
    y += 12.5;
  }
  const remarks = [...new Set(eob.lines.flatMap((line) => line.remarks ?? []))];
  if (remarks.length) {
    y += 12;
    doc.setFont("helvetica", "bold");
    doc.text("Remark codes", 36, y);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(7.4);
    setColor(doc, MUTED);
    remarks.forEach((code, index) => doc.text(`${code}: ${(remarkText.get(code) ?? "").slice(0, 140)}`, 36, y + 13 + index * 11));
    y += 13 + remarks.length * 11;
  }
  y += 18;
  doc.setFontSize(7.4);
  setColor(doc, MUTED);
  doc.text("You have the right to appeal this decision. Your appeal must be filed within 180 days of the date processed shown above.", 36, y);
  doc.text("Your provider may bill you up to the amount shown under You Owe. Compare this statement with any bill you receive.", 36, y + 11);
  footer(doc);
  return doc.output("arraybuffer");
}

interface SampleFile { label: string; path: string; kind: "bill" | "eob" | "photo" }
interface Scenario {
  id: string;
  title: string;
  story: string;
  tests: string[];
  statement: StatementData;
  files: SampleFile[];
  coverageClauseId?: string;
}

const SCENARIOS: Scenario[] = [
  { id: "multi-visit", title: "One statement, three visits", story: "Casey's hospital statement lists a knee MRI twice, lab tests that belong in one panel, an emergency visit coded Level 5 for a cold, and a denied brain MRI.", tests: ["Duplicate charge", "Unbundled labs", "ER level check", "Denied claim", "Insurer statement"], statement: riverbendStatement, coverageClauseId: "policy-diagnostic-imaging-necessity", files: [{ label: "Hospital statement", path: "riverbend-statement.pdf", kind: "bill" }, { label: "Insurer EOB", path: "riverbend-eob.pdf", kind: "eob" }] },
  { id: "duplicate-mri", title: "The same MRI billed twice", story: "One lumbar spine MRI appears on two lines with the same date and no repeat modifier.", tests: ["Duplicate charge", "Price check"], statement: lakeshoreDuplicate, files: [{ label: "Imaging statement", path: "lakeshore-statement.pdf", kind: "bill" }] },
  { id: "phone-photo", title: "A photo of a paper bill", story: "The same imaging statement, photographed at an angle. Marrow reads it on your device with local text recognition, or Gemini Nano where available.", tests: ["Photo and scan reading", "Duplicate charge"], statement: lakeshoreDuplicate, files: [{ label: "Phone photo (JPG)", path: "lakeshore-photo.jpg", kind: "photo" }, { label: "Scanned copy (PDF)", path: "lakeshore-scan.pdf", kind: "photo" }] },
  { id: "unbundled-labs", title: "Lab tests billed separately", story: "Calcium and potassium are part of the metabolic panel, and two blood counts overlap, yet each is billed on its own line.", tests: ["Unbundled labs", "Price check"], statement: northgateLabs, files: [{ label: "Lab statement", path: "northgate-statement.pdf", kind: "bill" }] },
  { id: "er-level", title: "A Level 5 ER bill for a cold", story: "The emergency visit is coded at the highest level, but the only diagnosis is a common cold.", tests: ["ER level check", "Price check"], statement: mercyRidgeEr, files: [{ label: "Emergency statement", path: "mercy-ridge-statement.pdf", kind: "bill" }] },
  { id: "denied-mri", title: "A denied brain MRI", story: "The insurer denied a brain MRI as not medically necessary, although it was ordered for migraine and headache. Add the plan's imaging coverage to estimate an appeal.", tests: ["Denied claim", "Insurer statement", "Appeal packet"], statement: beaconDenial, coverageClauseId: "policy-diagnostic-imaging-necessity", files: [{ label: "Neurology statement", path: "beacon-statement.pdf", kind: "bill" }, { label: "Insurer EOB", path: "beacon-eob.pdf", kind: "eob" }] },
  { id: "clean-bill", title: "A bill with nothing wrong", story: "A routine check-up priced close to published rates. Marrow should find nothing to dispute.", tests: ["No false alarms"], statement: cedarParkClean, files: [{ label: "Clinic statement", path: "cedar-park-statement.pdf", kind: "bill" }] },
  { id: "long-stay", title: "A three-day hospital stay", story: "A 44-line, three-page inpatient statement for an appendectomy, with a pathology exam billed twice and overlapping blood counts.", tests: ["Multi-page bill", "Duplicate charge", "Unbundled labs"], statement: stBrigidInpatient, files: [{ label: "Inpatient statement", path: "st-brigid-statement.pdf", kind: "bill" }] },
  { id: "australia", title: "An Australian GP invoice", story: "A Sydney clinic charges the same GP consultation twice on one day, priced well above the Medicare Benefits Schedule.", tests: ["Non-US pricing", "Duplicate charge"], statement: harboursideAu, files: [{ label: "GP tax invoice", path: "harbourside-invoice.pdf", kind: "bill" }] },
];

function expectedFor(statement: StatementData, policyClauseIds: string[] = []) {
  const claim = { ...statementToClaim(statement), policyClauseIds };
  const report = runDeterministicAudit(claim, { schedules: getBundledSchedulesForCountry(claim.countryCode ?? "") });
  const charges = patientChargesToReview(claim, report);
  return {
    countryCode: claim.countryCode,
    currency: claim.currency,
    lineCount: claim.lineItems.length,
    totalBilledMinor: claim.totalBilledMinor,
    patientResponsibilityMinor: claim.patientResponsibilityMinor ?? null,
    potentialSavingsMinor: charges && (claim.patientResponsibilityMinor == null || charges.total <= claim.patientResponsibilityMinor) ? charges.total : null,
    ruleIds: [...new Set(report.flags.map((flag) => flag.ruleId))].sort(),
  };
}

function render(command: string, args: string[]) {
  try { execFileSync(command, args, { stdio: "pipe" }); return true; } catch { return false; }
}

async function photograph(sourcePdf: string, jpgOut: string, pdfOut: string) {
  const tmp = fs.mkdtempSync(path.join(fs.realpathSync(process.env.TMPDIR ?? "/tmp"), "marrow-photo-"));
  if (!render("pdftoppm", ["-r", "150", "-png", "-f", "1", "-l", "1", sourcePdf, path.join(tmp, "page")])) {
    console.warn("pdftoppm not found; skipping the photographed sample.");
    return;
  }
  const png = fs.readdirSync(tmp).find((name) => name.endsWith(".png"))!;
  const dataUrl = `data:image/png;base64,${fs.readFileSync(path.join(tmp, png)).toString("base64")}`;
  const { chromium } = await import("playwright");
  const browser = await chromium.launch();
  const page = await browser.newPage();
  const jpegBase64 = await page.evaluate(async (src) => {
    const image = new Image();
    image.src = src;
    await image.decode();
    const canvas = document.createElement("canvas");
    canvas.width = image.width + 120;
    canvas.height = image.height + 120;
    const ctx = canvas.getContext("2d")!;
    ctx.fillStyle = "#6f6a62";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.translate(canvas.width / 2, canvas.height / 2);
    ctx.rotate((0.9 * Math.PI) / 180);
    ctx.filter = "blur(0.5px) sepia(0.18) brightness(0.97)";
    ctx.drawImage(image, -image.width / 2, -image.height / 2);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.filter = "none";
    const shade = ctx.createLinearGradient(0, 0, canvas.width, canvas.height);
    shade.addColorStop(0, "rgba(255,255,255,0.06)");
    shade.addColorStop(1, "rgba(0,0,0,0.14)");
    ctx.fillStyle = shade;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    const noise = ctx.getImageData(0, 0, canvas.width, canvas.height);
    let seed = 7;
    for (let index = 0; index < noise.data.length; index += 4) {
      seed = (seed * 1103515245 + 12345) & 0x7fffffff;
      const delta = ((seed % 21) - 10) * 0.9;
      noise.data[index] += delta; noise.data[index + 1] += delta; noise.data[index + 2] += delta;
    }
    ctx.putImageData(noise, 0, 0);
    return canvas.toDataURL("image/jpeg", 0.82).split(",")[1];
  }, dataUrl);
  await browser.close();
  const jpeg = Buffer.from(jpegBase64, "base64");
  fs.writeFileSync(jpgOut, jpeg);
  const doc = new jsPDF({ unit: "pt", format: "letter" });
  doc.addImage(jpeg.toString("base64"), "JPEG", 0, 0, 612, 792);
  fs.writeFileSync(pdfOut, Buffer.from(doc.output("arraybuffer")));
  fs.rmSync(tmp, { recursive: true, force: true });
}

async function main() {
  fs.mkdirSync(OUT, { recursive: true });
  for (const statement of ALL_STATEMENTS) {
    const files = SCENARIOS.flatMap((scenario) => scenario.statement === statement ? scenario.files : []);
    for (const file of files) {
      if (file.kind === "bill") fs.writeFileSync(path.join(OUT, file.path), Buffer.from(renderStatement(statement)));
      if (file.kind === "eob") fs.writeFileSync(path.join(OUT, file.path), Buffer.from(renderEob(statement)));
    }
  }
  await photograph(path.join(OUT, "lakeshore-statement.pdf"), path.join(OUT, "lakeshore-photo.jpg"), path.join(OUT, "lakeshore-scan.pdf"));

  const manifest = SCENARIOS.map((scenario) => {
    const first = scenario.files[0];
    const thumb = `thumbs/${scenario.id}.png`;
    fs.mkdirSync(path.join(OUT, "thumbs"), { recursive: true });
    const source = path.join(OUT, first.kind === "photo" ? "lakeshore-scan.pdf" : first.path);
    if (render("pdftoppm", ["-r", "48", "-png", "-singlefile", "-f", "1", "-l", "1", source, path.join(OUT, "thumbs", scenario.id)])) {
      // pdftoppm writes <id>.png
    }
    return {
      id: scenario.id,
      title: scenario.title,
      story: scenario.story,
      tests: scenario.tests,
      thumbnail: fs.existsSync(path.join(OUT, thumb)) ? `/samples/${thumb}` : null,
      files: scenario.files.map((file) => ({ ...file, path: `/samples/${file.path}` })),
      coverageClauseId: scenario.coverageClauseId ?? null,
      expected: expectedFor(scenario.statement),
      expectedWithCoverage: scenario.coverageClauseId ? expectedFor(scenario.statement, [scenario.coverageClauseId]) : null,
    };
  });
  fs.writeFileSync(path.join(OUT, "manifest.json"), `${JSON.stringify(manifest, null, 2)}\n`);
  console.log(manifest.map((entry) => `${entry.id}: ${entry.expected.lineCount} lines · savings ${entry.expected.potentialSavingsMinor} · ${entry.expected.ruleIds.join(", ") || "no findings"}${entry.expectedWithCoverage ? ` · with coverage ${entry.expectedWithCoverage.potentialSavingsMinor}` : ""}`).join("\n"));
}

void main();
