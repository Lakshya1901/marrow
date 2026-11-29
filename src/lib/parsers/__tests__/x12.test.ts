import { describe, expect, it } from "vitest";
import * as fc from "fast-check";
import { parseX12ToClaimDocument, serializeClaimDocumentToX12 } from "@/lib/parsers/x12";
import { SAMPLE_835_ERA_X12, SAMPLE_837_CLAIM_EDI } from "@/data/fixtures/x12-samples";

describe("EDI X12 835 / 837 Deterministic Parser & Round-Trip Serializer", () => {
  it("parses bundled 835 ERA and 837 Claim fixtures accurately", () => {
    const era = parseX12ToClaimDocument(SAMPLE_835_ERA_X12);
    expect(era.format).toBe("edi_835");
    expect(era.countryCode).toBe("US");
    expect(era.lineItems.length).toBe(4);
    expect(era.lineItems[0].cptCode).toBe("70553");
    expect(era.lineItems[0].billedMinor).toBe(345000);
    expect(era.lineItems[0].carcCodes).toContain("CO-50");
    expect(era.lineItems[0].rarcCodes).toContain("N115");

    const clm = parseX12ToClaimDocument(SAMPLE_837_CLAIM_EDI);
    expect(clm.format).toBe("edi_837");
    expect(clm.lineItems.length).toBe(2);
    expect(clm.lineItems[0].cptCode).toBe("99285");
    expect(clm.diagnosisCodes).toContain("J06.9");
  });

  it("P5: achieves structural and semantic round-trip equivalence across generated 835 and 837 claims", () => {
    fc.assert(
      fc.property(
        fc.constantFrom("835" as const, "837" as const),
        fc.array(
          fc.record({
            cptCode: fc.constantFrom("99285", "71046", "80053", "82310", "70553"),
            billedMinor: fc.integer({ min: 100, max: 500_000 }),
            units: fc.integer({ min: 1, max: 5 }),
            mod: fc.constantFrom("", "25", "59"),
          }),
          { minLength: 1, maxLength: 6 },
        ),
        (txType, generatedLines) => {
          const totalMinor = generatedLines.reduce((s, l) => s + l.billedMinor, 0);
          const doc = parseX12ToClaimDocument(
            txType === "835" ? SAMPLE_835_ERA_X12 : SAMPLE_837_CLAIM_EDI,
          );
          doc.totalBilledMinor = totalMinor;
          doc.lineItems = generatedLines.map((gl, idx) => ({
            id: `rt-${idx + 1}`,
            lineNumber: idx + 1,
            cptCode: gl.cptCode,
            description: `EDI ${txType} Service ${gl.cptCode}`,
            modifiers: gl.mod ? [gl.mod] : [],
            units: gl.units,
            billedMinor: gl.billedMinor,
            paidMinor: 0,
            serviceDate: "2026-08-07",
            setting: "facility",
            diagnosisCodes: [...doc.diagnosisCodes],
            carcCodes: idx === 0 && txType === "835" ? ["CO-50"] : [],
            rarcCodes: [],
          }));

          const canonicalEdi1 = serializeClaimDocumentToX12(doc);
          const reparsed = parseX12ToClaimDocument(canonicalEdi1);
          const canonicalEdi2 = serializeClaimDocumentToX12(reparsed);

          expect(canonicalEdi2).toBe(canonicalEdi1);
          expect(reparsed.totalBilledMinor).toBe(doc.totalBilledMinor);
          expect(reparsed.lineItems.length).toBe(doc.lineItems.length);
          expect(reparsed.lineItems.map((l) => [l.cptCode, l.billedMinor, l.units, l.modifiers])).toEqual(
            doc.lineItems.map((l) => [l.cptCode, l.billedMinor, l.units, l.modifiers]),
          );
        },
      ),
    );
  });
});
