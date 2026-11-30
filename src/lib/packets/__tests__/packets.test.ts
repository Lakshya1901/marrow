import { describe, expect, it } from "vitest";
import { buildPacketMarkdown, PERSISTENT_DISCLAIMER } from "@/lib/packets/markdown";
import { buildPacketPdfBytes } from "@/lib/packets/pdf";
import { runDeterministicAudit } from "@/lib/audit/engine";
import { getBundledSchedulesForCountry } from "@/lib/pricing/schedule-registry";
import { SYNTHETIC_SAMPLE_CASES } from "@/data/fixtures/sample-cases";

describe("Markdown & PDF Patient-Defense Exports", () => {
  it("embeds deterministic citations and persistent disclaimer in US Markdown and PDF packets", () => {
    const claim = SYNTHETIC_SAMPLE_CASES[3].buildClaim(); // Wrongful MRI Denial
    const report = runDeterministicAudit(claim, {
      schedules: getBundledSchedulesForCountry("US"),
    });

    for (const kind of ["insurer_appeal", "hospital_dispute", "state_regulator"] as const) {
      const md = buildPacketMarkdown(kind, claim, report);
      expect(md).toContain(PERSISTENT_DISCLAIMER);
      expect(md).toContain("70553");
      expect(md).toContain("CO-50");

      const pdfBytes = buildPacketPdfBytes(kind, claim, report);
      expect(pdfBytes.byteLength).toBeGreaterThan(800);
      const pdfHeader = new TextDecoder().decode(pdfBytes.slice(0, 5));
      expect(pdfHeader).toBe("%PDF-");
    }
  });

  it("exports a reimbursement cover letter with itemized charges and attachment guidance", () => {
    const claim = SYNTHETIC_SAMPLE_CASES[2].buildClaim();
    const report = runDeterministicAudit(claim);
    const message = "Please reimburse this itemized bill.";
    const lines = claim.lineItems.map(line => line.id);
    const markdown = buildPacketMarkdown("insurance_claim", claim, report, message);
    const pdf = new TextDecoder().decode(buildPacketPdfBytes("insurance_claim", claim, report, message, lines));
    expect(markdown).toContain(message);
    expect(markdown).toContain("proof of payment");
    expect(pdf).toContain("Insurance claim cover letter");
    expect(pdf).toContain("Itemized charges");
    expect(pdf).toContain("Line 1:");
  });

  it("marks regulator routing unavailable for non-US claims while keeping hospital dispute active", () => {
    const base = SYNTHETIC_SAMPLE_CASES[0].buildClaim();
    const auClaim = { ...base, countryCode: "AU", currency: "AUD" };
    const report = runDeterministicAudit(auClaim, {
      schedules: getBundledSchedulesForCountry("AU"),
    });

    const regMd = buildPacketMarkdown("state_regulator", auClaim, report);
    expect(regMd).toContain("Regulator routing unavailable");
    expect(regMd).toContain(PERSISTENT_DISCLAIMER);

    const hospMd = buildPacketMarkdown("hospital_dispute", auClaim, report);
    expect(hospMd).toContain("Request for Itemized Coding Audit");
    expect(hospMd).toContain("AU");
  });
});
