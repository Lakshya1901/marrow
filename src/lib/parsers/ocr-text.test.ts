import { runDeterministicAudit } from "@/lib/audit/engine";
import { describe, expect, it } from "vitest";
import { parseTextBillToClaimDocument } from "./text-json";

describe("bill text from OCR", () => {
  it("reads coded and uncoded charges while ignoring totals and ambiguous amounts", () => {
    const claim = parseTextBillToClaimDocument([
      "Service Country: USA",
      "Service Date: 2026-10-10",
      "CPT 83036 A1c blood test $125.00",
      "2026 Lab processing $1,025.50",
      "2026-10-10 Office visit $75.25",
      "Previous balance $180.00",
      "Consultation $20.00 $50.00",
      "Courtesy credit -$15.00",
      "Total $1,225.75",
    ].join("\n"), "scan.pdf", { fromScan: true });

    expect(claim.currency).toBe("USD");
    expect(claim.lineItems.map(({ cptCode, billedMinor, serviceDate }) => ({ cptCode, billedMinor, serviceDate }))).toEqual([
      { cptCode: "83036", billedMinor: 12500, serviceDate: "2026-10-10" },
      { cptCode: "", billedMinor: 102550, serviceDate: "2026-10-10" },
      { cptCode: "", billedMinor: 7525, serviceDate: "2026-10-10" },
    ]);
    expect(claim.totalBilledMinor).toBe(122575);
    expect(claim.extractionIncomplete?.omittedPagesOrLines).toBe(2);
  });

  it("leaves ambiguous dollar currencies unknown", () => {
    const claim = parseTextBillToClaimDocument("Office visit $50.00", "photo.png", { fromScan: true });
    expect(claim.currency).toBe("XXX");
    expect(claim.lineItems).toHaveLength(1);
  });
});

it("reads labeled shares and identifies the billing-office country", () => {
  const parsed = parseTextBillToClaimDocument([
    "Billing Office: 210 Market Plaza, Austin, TX 78701",
    "2026-10-19 CPT 73721 Knee MRI Billed $980.00 Your share $490.00",
    "2026-10-19 CPT 73721 Knee MRI Billed $980.00 Your share $0.00",
  ].join("\n"), "test bill", { fromScan: true });
  expect(parsed.countryCode).toBe("US");
  expect(parsed.currency).toBe("USD");
  expect(parsed.lineItems.map(line => [line.billedMinor, line.patientRespMinor])).toEqual([[98000, 49000], [98000, 0]]);
});


it("flags same-day duplicates without a recognized country or currency", () => {
  const parsed = parseTextBillToClaimDocument([
    "2026-10-19 Knee MRI $980.00",
    "2026-10-19 knee MRI $980.00",
    "2026-10-20 Knee MRI $980.00",
  ].join("\n"), "test bill", { fromScan: true });
  expect(parsed.countryCode).toBeNull();
  expect(parsed.currency).toBe("XXX");
  const report = runDeterministicAudit(parsed);
  expect(report.flags.find(flag => flag.ruleId === "RULE_1_DUPLICATE_CHARGE")?.affectedLineIds).toEqual([parsed.lineItems[1].id]);
});
