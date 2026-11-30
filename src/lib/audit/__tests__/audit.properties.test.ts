import { describe, expect, it } from "vitest";
import * as fc from "fast-check";
import { patientChargesToReview, runDeterministicAudit } from "@/lib/audit/engine";
import { getAllAvailableSchedules, getBundledSchedulesForCountry } from "@/lib/pricing/schedule-registry";
import {
  findCountryByCodeOrAlias,
  getCountryCatalog,
  searchCountryCatalog,
} from "@/lib/pricing/countries";
import { detectFacilityCountry } from "@/lib/pricing/country-detector";
import { buildCombinedExample, SYNTHETIC_SAMPLE_CASES } from "@/data/fixtures/sample-cases";
import type { ClaimDocument } from "@/types/marrow";

function makeBaseUsClaim(lineItems: ClaimDocument["lineItems"], diagnosisCodes: string[] = ["R07.9"]): ClaimDocument {
  const total = lineItems.reduce((s, l) => s + l.billedMinor, 0);
  return {
    id: "prop-claim",
    title: "Property Test Claim",
    format: "json",
    currency: "USD",
    totalBilledMinor: total,
    serviceDateStart: lineItems[0]?.serviceDate ?? "2026-04-12",
    serviceDateEnd: lineItems[lineItems.length - 1]?.serviceDate ?? "2026-04-12",
    facility: { name: "Test Facility", regionOrState: "OH", postalCode: "43215", countryCode: "US" },
    countryCode: "US",
    countryResolution: "detected",
    countryEvidence: "Detected from bill",
    diagnosisCodes,
    policyClauseIds: ["policy-er-prudent-layperson"],
    lineItems,
  };
}

describe("Marrow Deterministic Audit Engine — Properties & Coverage", () => {
  const usSchedules = getBundledSchedulesForCountry("US");
  const allSchedules = getAllAvailableSchedules();

  it("P1: conserves line-item minor-unit totals across currencies", () => {
    fc.assert(
      fc.property(
        fc.constantFrom("USD", "AUD", "CAD", "SGD", "EUR"),
        fc.array(fc.integer({ min: 100, max: 500_000 }), { minLength: 1, maxLength: 12 }),
        (currency, amounts) => {
          const lines = amounts.map((billedMinor, idx) => ({
            id: `l-${idx}`,
            lineNumber: idx + 1,
            cptCode: "99284",
            description: "Service",
            modifiers: [],
            units: 1,
            billedMinor,
            serviceDate: "2026-05-01",
            setting: "facility" as const,
            diagnosisCodes: ["R07.9"],
            carcCodes: [],
            rarcCodes: [],
          }));
          const expectedTotal = amounts.reduce((a, b) => a + b, 0);
          const doc: ClaimDocument = {
            ...makeBaseUsClaim(lines),
            currency,
            countryCode: currency === "USD" ? "US" : null,
            totalBilledMinor: expectedTotal,
          };
          const report = runDeterministicAudit(doc, { schedules: usSchedules });
          expect(report.totalBilledMinor).toBe(expectedTotal);
          expect(report.lineComparisons.reduce((s, c) => s + c.billedMinor, 0)).toBe(expectedTotal);
        },
      ),
    );
  });

  it("P3: deterministically detects identical (cptCode, serviceDate) duplicates without repeat modifiers 59/76/91", () => {
    fc.assert(
      fc.property(
        fc.constantFrom("83036", "84443", "71046", "93000"),
        fc.integer({ min: 500, max: 100_000 }),
        fc.boolean(),
        (cptCode, billedMinor, hasRepeatModifier) => {
          const doc = makeBaseUsClaim([
            {
              id: "dup-1",
              lineNumber: 1,
              cptCode,
              description: "Primary",
              modifiers: [],
              units: 1,
              billedMinor,
              serviceDate: "2026-06-18",
              setting: "laboratory",
              diagnosisCodes: ["E11.9"],
              carcCodes: [],
              rarcCodes: [],
            },
            {
              id: "dup-2",
              lineNumber: 2,
              cptCode,
              description: "Second",
              modifiers: hasRepeatModifier ? ["91"] : [],
              units: 1,
              billedMinor,
              serviceDate: "2026-06-18",
              setting: "laboratory",
              diagnosisCodes: ["E11.9"],
              carcCodes: [],
              rarcCodes: [],
            },
          ]);
          const report = runDeterministicAudit(doc, { schedules: usSchedules });
          const dupFlags = report.flags.filter((f) => f.ruleId === "RULE_1_DUPLICATE_CHARGE");
          if (hasRepeatModifier) {
            expect(dupFlags.length).toBe(0);
          } else {
            expect(dupFlags.length).toBe(1);
            expect(dupFlags[0].discrepancyMinor).toBe(billedMinor);
          }
        },
      ),
    );
  });

  it("P4: increasing any line's billed-to-benchmark ratio never lowers deterministic riskScore", () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 1000, max: 200_000 }),
        fc.integer({ min: 0, max: 300_000 }),
        (baseBilledMinor, deltaMinor) => {
          const build = (billedMinor: number) =>
            makeBaseUsClaim([
              {
                id: "spike-1",
                lineNumber: 1,
                cptCode: "71046",
                description: "Chest X-ray",
                modifiers: [],
                units: 1,
                billedMinor,
                serviceDate: "2026-04-12",
                setting: "facility",
                diagnosisCodes: ["R07.9"],
                carcCodes: [],
                rarcCodes: [],
              },
            ]);

          const r1 = runDeterministicAudit(build(baseBilledMinor), { schedules: usSchedules });
          const r2 = runDeterministicAudit(build(baseBilledMinor + deltaMinor), {
            schedules: usSchedules,
          });
          expect(r2.riskScore).toBeGreaterThanOrEqual(r1.riskScore);
        },
      ),
    );
  });

  it("executes all 4 synthetic sample cases cleanly without double-counting cents", () => {
    for (const sample of SYNTHETIC_SAMPLE_CASES) {
      const claim = sample.buildClaim();
      const report = runDeterministicAudit(claim, { schedules: usSchedules });
      expect(report.flags.length).toBeGreaterThan(0);
      expect(report.potentialDiscrepancyMinor).toBeGreaterThan(0);
      expect(report.potentialDiscrepancyMinor).toBeLessThanOrEqual(report.totalBilledMinor);
      for (const line of report.lineComparisons) {
        expect(line.potentialDiscrepancyMinor).toBeLessThanOrEqual(line.billedMinor);
      }
    }
  });

  it("verifies REQ-10.12: 249 ISO 3166-1 countries once each, UK/USA aliases, and multi-country schedule scoping", () => {
    const catalog = getCountryCatalog();
    expect(catalog.length).toBe(249);
    expect(new Set(catalog.map((c) => c.code)).size).toBe(249);

    expect(findCountryByCodeOrAlias("UK", catalog)?.code).toBe("GB");
    expect(findCountryByCodeOrAlias("USA", catalog)?.code).toBe("US");
    expect(searchCountryCatalog("united kingdom", catalog)[0]?.code).toBe("GB");
    expect(searchCountryCatalog("aland", catalog)[0]?.code).toBe("AX");

    // Ambiguous & home-address-only detection rules
    expect(
      detectFacilityCountry({ countryCode: "US", explicitServiceCountry: "CA" }).resolution,
    ).toBe("ambiguous");
    expect(detectFacilityCountry(undefined).resolution).toBe("unselected");

    // AU MBS: in-scope item 23 vs out-of-scope CPT 99285
    const auClaim: ClaimDocument = {
      id: "au-1",
      title: "Australia MBS Synthetic Claim",
      format: "json",
      currency: "AUD",
      totalBilledMinor: 35000,
      serviceDateStart: "2026-11-10",
      serviceDateEnd: "2026-11-10",
      facility: { name: "Sydney Clinic", countryCode: "AU" },
      countryCode: "AU",
      countryResolution: "detected",
      countryEvidence: "Detected from bill",
      diagnosisCodes: [],
      policyClauseIds: [],
      lineItems: [
        {
          id: "au-l1",
          lineNumber: 1,
          cptCode: "23",
          description: "GP Standard Attendance",
          modifiers: [],
          units: 1,
          billedMinor: 25000,
          serviceDate: "2026-11-10",
          setting: "non_facility",
          diagnosisCodes: [],
          carcCodes: [],
          rarcCodes: [],
        },
        {
          id: "au-l2",
          lineNumber: 2,
          cptCode: "99285",
          description: "Out-of-scope US CPT item",
          modifiers: [],
          units: 1,
          billedMinor: 10000,
          serviceDate: "2026-11-10",
          setting: "facility",
          diagnosisCodes: [],
          carcCodes: [],
          rarcCodes: [],
        },
      ],
    };
    const auReport = runDeterministicAudit(auClaim, { schedules: allSchedules });
    expect(auReport.benchmarkedLineCount).toBe(1);
    expect(auReport.unbenchmarkedLineCount).toBe(1);
    expect(auReport.applicableBenchmarkTotalMinor).toBe(4505); // A$45.05 from MBS-XML-20261101

    // Canada Ontario requires scheme confirmation before tariff applies
    const caUnconfirmed: ClaimDocument = {
      ...auClaim,
      id: "ca-1",
      currency: "CAD",
      countryCode: "CA",
      lineItems: [
        { ...auClaim.lineItems[0], cptCode: "A003", billedMinor: 40000 },
      ],
    };
    const caBlocked = runDeterministicAudit(caUnconfirmed, { schedules: allSchedules });
    expect(caBlocked.benchmarkedLineCount).toBe(0);

    const caConfirmed: ClaimDocument = {
      ...caUnconfirmed,
      requiresSchemeDetail: {
        countryCode: "CA",
        prompt: "Confirm province",
        field: "regionOrState",
        options: ["Ontario (ON)"],
        selectedValue: "Ontario (ON)",
      },
    };
    const caReport = runDeterministicAudit(caConfirmed, { schedules: allSchedules });
    expect(caReport.benchmarkedLineCount).toBe(1);
    expect(caReport.applicableBenchmarkTotalMinor).toBe(9560); // CA$95.60 from OHIP master

    // Bill review only country (JP) leaves all lines unbenchmarked while preserving JPY total
    const jpReport = runDeterministicAudit(
      { ...auClaim, currency: "JPY", countryCode: "JP" },
      { schedules: allSchedules },
    );
    expect(jpReport.benchmarkedLineCount).toBe(0);
    expect(jpReport.totalBilledMinor).toBe(35000);
  });

  it("emits missing_evidence prompt instead of fabricating conclusions when diagnoses are absent", () => {
    const doc = makeBaseUsClaim(
      [
        {
          id: "er-no-dx",
          lineNumber: 1,
          cptCode: "99285",
          description: "ER Visit",
          modifiers: [],
          units: 1,
          billedMinor: 20000,
          serviceDate: "2026-04-12",
          setting: "facility",
          diagnosisCodes: [],
          carcCodes: [],
          rarcCodes: [],
        },
      ],
      [],
    );
    const report = runDeterministicAudit(doc, { schedules: usSchedules });
    expect(report.missingEvidencePrompts.length).toBeGreaterThan(0);
    expect(report.flags.some((f) => f.evidenceStatus === "missing_evidence")).toBe(true);
  });
});

it("totals patient amounts once per line and excludes benchmark-only charges", () => {
  const claim = buildCombinedExample();
  const options = { schedules: getBundledSchedulesForCountry("US") };
  const review = patientChargesToReview(claim, runDeterministicAudit(claim, options));
  expect(review?.amounts.map(({ line, amount }) => [line.lineNumber, amount])).toEqual([
    [3, 49000], [6, 2200], [7, 2000], [8, 345000],
  ]);
  expect(review?.total).toBe(398200);

  const duplicateOnly = SYNTHETIC_SAMPLE_CASES.find(example => example.key === "duplicate_mri")!.buildClaim();
  expect(patientChargesToReview(duplicateOnly, runDeterministicAudit(duplicateOnly, options))?.total).toBe(49000);

  claim.lineItems[2].patientRespMinor = undefined;
  expect(patientChargesToReview(claim, runDeterministicAudit(claim, options))).toBeNull();
});
