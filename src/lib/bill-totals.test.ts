import { describe, expect, it } from "vitest";
import { SYNTHETIC_SAMPLE_CASES } from "@/data/fixtures/sample-cases";
import { getInsurancePaid, parseStatementAmount } from "./bill-totals";

describe("insurance statement amounts", () => {
  it("accepts grouped amounts, zero payments, and currency-specific precision", () => {
    expect(parseStatementAmount("1,020.50", "USD")).toBe(102050);
    expect(parseStatementAmount("0", "USD")).toBe(0);
    expect(parseStatementAmount("530", "JPY")).toBe(530);
    expect(parseStatementAmount("530.25", "JPY")).toBeNull();
    expect(parseStatementAmount("1,02.00", "USD")).toBeNull();
    expect(parseStatementAmount("9,999,999,999,999,999.00", "USD")).toBeNull();
  });

  it("uses documented payments without inferring payment from the bill balance", () => {
    const claim = SYNTHETIC_SAMPLE_CASES[2].buildClaim();
    expect(getInsurancePaid(claim)).toBeNull();
    claim.lineItems[0].paidMinor = 49000;
    expect(getInsurancePaid(claim)).toBeNull();
    claim.lineItems[1].paidMinor = 8000;
    claim.lineItems[2].paidMinor = 0;
    expect(getInsurancePaid(claim)).toBe(57000);
    expect(getInsurancePaid({ ...claim, insurancePaidMinor: 0 })).toBe(0);
  });
});
