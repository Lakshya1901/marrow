import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { ALL_STATEMENTS } from "@/data/statements";
import { patientChargesToReview, runDeterministicAudit } from "@/lib/audit/engine";
import { getBundledSchedulesForCountry } from "@/lib/pricing/schedule-registry";
import { statementToClaim } from "@/lib/statements/to-claim";
import type { ClaimLineItem } from "@/types/marrow";
import { readPdfText } from "../pdf-text";
import { parseStatementText } from "../statement";
import manifest from "../../../../public/samples/manifest.json";

async function textOf(publicPath: string) {
  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const data = new Uint8Array(fs.readFileSync(path.join("public", publicPath)));
  const pdf = await pdfjs.getDocument({ data, standardFontDataUrl: `${path.resolve("node_modules/pdfjs-dist/standard_fonts")}/` }).promise;
  const result = await readPdfText(pdf);
  await pdf.destroy();
  return result;
}

const comparable = (line: ClaimLineItem) => {
  const { id: _id, allowedMinor: _allowed, ...rest } = line;
  return rest;
};

function review(claim: ReturnType<typeof statementToClaim>, policyClauseIds: string[] = []) {
  const withTerms = { ...claim, policyClauseIds };
  const report = runDeterministicAudit(withTerms, { schedules: getBundledSchedulesForCountry(claim.countryCode ?? "") });
  const charges = patientChargesToReview(withTerms, report);
  return {
    potentialSavingsMinor: charges && (withTerms.patientResponsibilityMinor == null || charges.total <= withTerms.patientResponsibilityMinor) ? charges.total : null,
    ruleIds: [...new Set(report.flags.map((flag) => flag.ruleId))].sort(),
  };
}

describe("downloadable sample bills", () => {
  for (const entry of manifest) {
    for (const file of entry.files.filter((item) => item.kind === "bill")) {
      it(`${file.path} reads back exactly as its source statement`, async () => {
        const source = ALL_STATEMENTS.find((statement) => file.path.includes(statement.id.split("-")[0]))!;
        const { text, omittedPages, pagesWithoutText } = await textOf(file.path);
        expect(omittedPages).toBe(0);
        expect(pagesWithoutText).toEqual([]);
        const parsed = parseStatementText(text, path.basename(file.path))!;
        expect(parsed).not.toBeNull();
        const expected = statementToClaim(source);
        expect(parsed.claim.extractionIncomplete).toBeUndefined();
        expect(parsed.claim.lineItems.map(comparable)).toEqual(expected.lineItems.map(comparable));
        expect(parsed.claim).toMatchObject({
          currency: expected.currency,
          countryCode: expected.countryCode,
          totalBilledMinor: expected.totalBilledMinor,
          patientResponsibilityMinor: expected.patientResponsibilityMinor,
          facility: expected.facility,
        });
        expect(parsed.claim.patient).toMatchObject({ fullName: source.patient.name, accountNumber: source.accountNumber });

        const result = review(parsed.claim);
        expect(result).toEqual({ potentialSavingsMinor: entry.expected.potentialSavingsMinor, ruleIds: entry.expected.ruleIds });
        if (entry.coverageClauseId && entry.expectedWithCoverage) {
          expect(review(parsed.claim, [entry.coverageClauseId]).potentialSavingsMinor).toBe(entry.expectedWithCoverage.potentialSavingsMinor);
        }
      });
    }
    for (const file of entry.files.filter((item) => item.kind === "eob")) {
      it(`${file.path} reads as a confirmed insurer statement`, async () => {
        const source = ALL_STATEMENTS.find((statement) => file.path.includes(statement.id.split("-")[0]))!;
        const { text } = await textOf(file.path);
        const parsed = parseStatementText(text, path.basename(file.path))!;
        const owed = source.eob!.lines.reduce((sum, line) => sum + line.owed, 0);
        const paid = source.eob!.lines.reduce((sum, line) => sum + line.paid, 0);
        expect(parsed.claim.title).toBe("Explanation of benefits");
        expect(parsed.claim.lineItems).toHaveLength(source.eob!.lines.length);
        expect(parsed.statement).toEqual({ patientShareMinor: owed, paidMinor: paid, confirmed: true });
        expect(parsed.claim.countryCode).toBe("US");
      });
    }
  }

  it("the in-app example is the same statement as the downloadable PDF", async () => {
    const { buildCombinedExample } = await import("@/data/fixtures/sample-cases");
    const example = buildCombinedExample();
    const { text } = await textOf("/samples/riverbend-statement.pdf");
    const parsed = parseStatementText(text, "riverbend-statement.pdf")!;
    expect(parsed.claim.lineItems.map(comparable)).toEqual(example.lineItems.map(comparable));
    expect(review(parsed.claim, example.policyClauseIds).potentialSavingsMinor).toBe(398_200);
  });
});
