import { describe, expect, it } from "vitest";
import { savedReviewSchema } from "../vault";

const checklist = {
  title: "Medical bill checklist", currency: "USD", potentialSavingsMinor: 49000,
  countryCode: "US", ruleIds: ["RULE_1_DUPLICATE_CHARGE"], lineCount: 2,
  resolutionStatus: "reviewing", updatedAtMs: 1_800_000_000_000,
};

describe("saved review boundary", () => {
  it("accepts the fixed de-identified checklist", () => {
    expect(savedReviewSchema.parse(checklist)).toEqual(checklist);
  });

  it.each(["patientName", "providerName", "streetAddress", "dateOfBirth", "ssn", "email", "claimId", "memberId", "accountId", "serviceDate", "rawText"])(
    "rejects an additional %s field", (field) => {
      expect(savedReviewSchema.safeParse({ ...checklist, [field]: "restricted" }).success).toBe(false);
    },
  );

  it("rejects free text in every string slot and invalid numeric values", () => {
    for (const field of ["title", "currency", "countryCode", "resolutionStatus", "potentialSavingsMinor", "lineCount", "updatedAtMs"]) {
      expect(savedReviewSchema.safeParse({ ...checklist, [field]: "patient@example.com" }).success).toBe(false);
    }
    expect(savedReviewSchema.safeParse({ ...checklist, ruleIds: ["patient@example.com"] }).success).toBe(false);
    expect(savedReviewSchema.safeParse({ ...checklist, potentialSavingsMinor: 1.5 }).success).toBe(false);
  });
});
