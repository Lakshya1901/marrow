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
