import { describe, expect, it } from "vitest";
import * as fc from "fast-check";
import {
  redactClaimDocument,
  validatePolicyClauseForCloud,
  validatePreCloudRouteBPayload,
} from "@/lib/privacy/redactor";
import type { ClaimDocument } from "@/types/marrow";

describe("Zero-PII Privacy Shield — Properties & Pre-Cloud Guards", () => {
  it("P2: strips all PII while preserving 100% of CPT, HCPCS, ICD-10, CARC/RARC codes and minor-unit amounts", () => {
    fc.assert(
      fc.property(
        fc.constantFrom("Jordan Taylor", "Alex Morgan", "Samir Patel"),
        fc.constantFrom("99285", "70553", "80053", "J1100", "G0439"),
        fc.constantFrom("R51.9", "J06.9", "E11.9", "I10"),
        fc.constantFrom("CO-50", "CO-97", "PR-1"),
        fc.integer({ min: 1500, max: 250_000 }),
        (fullName, cptCode, icd10, carcCode, billedMinor) => {
          const claim: ClaimDocument = {
            id: "pii-test",
            title: "PII Test",
            format: "txt",
            currency: "USD",
            totalBilledMinor: billedMinor,
            serviceDateStart: "2026-05-01",
            serviceDateEnd: "2026-05-01",
            facility: { name: "Civic Clinic", countryCode: "US" },
            countryCode: "US",
            countryResolution: "detected",
            countryEvidence: "Detected",
            patient: {
              fullName,
              dateOfBirth: "1985-04-19",
              ssn: "000-12-3456", // isolated unit test dummy format
              phone: "(555) 234-5678",
              email: "patient.test@example.com",
              streetAddress: "123 Maple Street, Boston, MA 02116",
              memberId: "MEM-889911",
              policyId: "POL-445566",
              accountNumber: "ACCT-778899",
            },
            diagnosisCodes: [icd10],
            policyClauseIds: [],
            lineItems: [
              {
                id: "li-1",
                lineNumber: 1,
                cptCode,
                description: "Clinical service",
                modifiers: ["25"],
                units: 1,
                billedMinor,
                serviceDate: "2026-05-01",
                setting: "facility",
                diagnosisCodes: [icd10],
                carcCodes: [carcCode],
                rarcCodes: ["N115"],
              },
            ],
          };

          const diff = redactClaimDocument(claim);
          expect(diff.isClean).toBe(true);
          expect(diff.redactedText).not.toContain(fullName);
          expect(diff.redactedText).not.toContain("000-12-3456");
          expect(diff.redactedText).not.toContain("patient.test@example.com");
          expect(diff.redactedText).not.toContain("MEM-889911");
          expect(diff.redactedText).not.toContain("POL-445566");

          expect(diff.preservedCodes.cptAndHcpcs).toContain(cptCode);
          expect(diff.preservedCodes.modifiers).toContain("25");
          expect(diff.preservedCodes.icd10).toContain(icd10);
          expect(diff.preservedCodes.carcRarc).toContain(carcCode);
          expect(diff.preservedCodes.carcRarc).toContain("N115");
          expect(diff.preservedCodes.monetaryAmountsMinor).toContain(billedMinor);

          const serializedSummary = JSON.stringify(diff.redactedSummary);
          expect(serializedSummary).not.toContain(fullName);
          expect(serializedSummary).not.toContain("2026-05-01"); // real date replaced by Day 1
          expect(validatePreCloudRouteBPayload(diff.redactedSummary).valid).toBe(true);
        },
      ),
    );
  });

  it("blocks unresolved identifiers or bill prose in Feature C policy clauses", () => {
    expect(validatePolicyClauseForCloud("Emergency services covered under prudent layperson rules.").valid).toBe(true);
    expect(validatePolicyClauseForCloud("Contact jane.doe@gmail.com Member ID: ABC12345").valid).toBe(false);
    expect(validatePolicyClauseForCloud("Guarantor owes Amount Due $500.00 on Statement Date").valid).toBe(false);
  });
});
