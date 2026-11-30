import { expect, it } from "vitest";
import { parsePdfBillSections } from "./pdf-tables";
import { runDeterministicAudit } from "@/lib/audit/engine";

it("keeps itemized bills and EOBs separate and ignores audit prose", () => {
  const sections = parsePdfBillSections(`
Test Case 1: Itemized ER Statement
Summit Valley | NPI: 1000000001 | Tax ID: 00-0000001
Date of Service 10/04/2026
Primary ICD-10 S93.401A
Rev Code CPT / HCPCS Service Description Qty Unit Charge Total Charge
0450 99285 Emergency Dept Visit (High
Complexity)
1 $4,250.00 $4,250.00
0320 73610 X-Ray Exam of Ankle 1 $680.00 $680.00
0320 73610 X-Ray Exam of Ankle 1 $680.00 $680.00
0250 (None) Acetaminophen 500mg Oral Tablet 2 $145.00 $290.00
Total Billed Charges $5,900.00
[Page 2]
Insurance Plan Paid -$2,180.00
Patient Balance Due (Due
11/27/2026) $2,700.00
Test Case 2: Insurer Denial
Date of Service 10/18/2026 Primary ICD-10 K80.10
CPT / Mod Service Description Net. Billed Allowed Plan Paid Adj / Denial
Code EOB Pat. Resp.
74300 Intraoperative
Cholangiography In $1,420.00 $0.00 $0.00 PR-50
(Denied)
$1,420.00
00790-
QZ
Anesthesia Out $3,800.00 $650.00 $650.00 PR-242
(OON Bal.)
$3,150.00
Totals $5,220.00 $650.00 $650.00 -$0.00
$4,570.00

Provider Final Statement Sent to Patient: Balance Billed to Patient: $5,190.00
Developer Audit Key (Planted Errors)
1. Another charge 73610 should add $680.00.
`, "packet.pdf");
  expect(sections).toHaveLength(2);
  const [bill, eob] = sections;
  expect(bill.claim).toMatchObject({ totalBilledMinor: 590000, patientResponsibilityMinor: 270000, insurancePaidMinor: 218000, currency: "USD" });
  expect(bill.claim.extractionIncomplete).toBeUndefined();
  expect(bill.claim.lineItems.map((line) => line.cptCode)).toEqual(["99285", "73610", "73610", ""]);
  expect(bill.claim.lineItems[3]).toMatchObject({ units: 2, billedMinor: 29000 });
  expect(runDeterministicAudit(bill.claim).flags.some((flag) => flag.ruleId === "RULE_1_DUPLICATE_CHARGE")).toBe(true);
  expect(eob.claim.rawUnredactedText).not.toContain("Another charge");
  expect(eob.claim).toMatchObject({ totalBilledMinor: 522000, patientResponsibilityMinor: 519000 });
  expect(eob.claim.lineItems[1]).toMatchObject({ cptCode: "00790", modifiers: ["QZ"], carcCodes: ["PR-242"] });
  expect(eob.statement).toEqual({ patientShareMinor: 457000, paidMinor: 65000, confirmed: true });
  expect(runDeterministicAudit(eob.claim).flags.some((flag) => flag.ruleId === "RULE_5_WRONGFUL_DENIAL" && flag.evidenceStatus === "missing_evidence")).toBe(true);
});
