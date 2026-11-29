import type { ClaimDocument, AuditReport } from "@/types/marrow";

export const PERSISTENT_DISCLAIMER =
  "For informational billing analysis only; not legal or medical advice.";

function fmtMoney(minor: number, currency: string): string {
  const symbol =
    currency === "USD"
      ? "$"
      : currency === "AUD"
        ? "A$"
        : currency === "CAD"
          ? "CA$"
          : currency === "EUR"
            ? "€"
            : currency === "GBP"
              ? "£"
              : currency === "NZD"
                ? "NZ$"
                : currency === "SGD"
                  ? "S$"
                  : currency === "INR"
                    ? "₹"
                    : `${currency} `;
  return `${symbol}${(minor / 100).toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function buildEvidenceSection(report: AuditReport, doc: ClaimDocument): string {
  const lines: string[] = [];
  lines.push("## Billing evidence");
  if (doc.extractionIncomplete?.isIncomplete) lines.push("- This review covers the charges Marrow could read. Some of the bill is missing from the review.");
  lines.push(`- **Claim Reference:** \`${doc.id}\``);
  lines.push(`- **Country of Care:** ${report.countryCode ?? "Unselected"} (${report.countryResolution})`);
  lines.push(`- **Total Billed:** ${fmtMoney(report.totalBilledMinor, report.currency)} (${report.currency})`);
  if (report.benchmarkedLineCount > 0) {
    lines.push(
      `- **Applicable Benchmark Total:** ${fmtMoney(report.applicableBenchmarkTotalMinor, report.currency)} (${report.benchmarkedLineCount} benchmarked line(s); ${report.unbenchmarkedLineCount} unbenchmarked)`,
    );
  } else {
    lines.push(
      `- **Applicable Benchmark Total:** Unbenchmarked (${report.unbenchmarkedLineCount} line(s) without an active compatible rate)`,
    );
  }
  lines.push(
    `- **Potential Discrepancy Amount (Deduplicated):** ${fmtMoney(report.potentialDiscrepancyMinor, report.currency)}`,
  );
  lines.push(`- **Deterministic Forensic Risk Score:** ${report.riskScore}/100`);
  lines.push("");

  if (report.scheduleProvenance.length > 0) {
    lines.push("### Referenced Official Pricing Schedules");
    for (const s of report.scheduleProvenance) {
      lines.push(
        `- **${s.scheduleName}** (\`${s.scheduleId}\`, Release \`${s.releaseId}\`, Effective ${s.effectivePeriod}) — ${s.sourceUrl}`,
      );
    }
    lines.push("");
  }

  lines.push("### Line-Item Audit Findings");
  if (report.flags.length === 0) {
    lines.push("- No deterministic billing discrepancies were flagged against active rules.");
  } else {
    for (const flag of report.flags) {
      const codes = [
        flag.citedCodes.cptCodes.length ? `Codes: ${flag.citedCodes.cptCodes.join(", ")}` : "",
        flag.citedCodes.icd10Codes?.length ? `ICD-10: ${flag.citedCodes.icd10Codes.join(", ")}` : "",
        flag.citedCodes.carcCodes?.length ? `CARC: ${flag.citedCodes.carcCodes.join(", ")}` : "",
        flag.citedCodes.policyClauseId ? `Policy: ${flag.citedCodes.policyClauseId}` : "",
        flag.citedCodes.ncciPair
          ? `NCCI Pair: ${flag.citedCodes.ncciPair.column1} + ${flag.citedCodes.ncciPair.column2}`
          : "",
      ]
        .filter(Boolean)
        .join(" | ");
      const benchRef = flag.benchmarkCitation
        ? ` [${flag.benchmarkCitation.countryCode} · ${flag.benchmarkCitation.scheduleId} · ${flag.benchmarkCitation.releaseId}]`
        : "";
      lines.push(
        `- **${flag.title}** (${flag.severity.toUpperCase()} · ${fmtMoney(flag.deduplicatedDiscrepancyMinor, flag.currency)}${benchRef}): ${flag.forensicSummary}${codes ? ` (${codes})` : ""}`,
      );
    }
  }
  return lines.join("\n");
}

export type PacketKind = "insurer_appeal" | "state_regulator" | "hospital_dispute";

export function buildPacketMarkdown(
  kind: PacketKind,
  doc: ClaimDocument,
  report: AuditReport,
  aiNarrative?: string,
): string {
  const facilityLabel = doc.facility?.name || "[Treating Facility]";
  const payerLabel = doc.payer?.name || "[Health Plan / Payer]";
  const dateRange =
    doc.serviceDateStart === doc.serviceDateEnd
      ? doc.serviceDateStart
      : `${doc.serviceDateStart} to ${doc.serviceDateEnd}`;
  const evidence = buildEvidenceSection(report, doc);
  const isUS = report.countryCode === "US";

  if (kind === "insurer_appeal") {
    return [
      `# Insurer Internal Appeal Packet`,
      ``,
      `> **Notice:** ${PERSISTENT_DISCLAIMER}`,
      ``,
      `**To:** Member Appeals & Grievances Department — ${payerLabel}`,
      `**Claim ID:** \`${doc.id}\` | **Service Dates:** ${dateRange}`,
      `**Provider / Facility:** ${facilityLabel}`,
      `**Patient / Member Reference:** [REDACTED — Attach member ID on submission]`,
      ``,
      `## Request for Reconsideration & Claim Re-Adjudication`,
      `I am writing to formally request an internal level-1 appeal and claim re-adjudication for services rendered on ${dateRange} at ${facilityLabel}. An objective review of the itemized charges, diagnostic coding, and remittance adjustments identifies ${report.flags.length} documented billing or coverage discrepancy finding(s) totaling **${fmtMoney(report.potentialDiscrepancyMinor, report.currency)}**.`,
      ``,
      aiNarrative ? `## Policy & Clinical Context\n${aiNarrative}\n` : "",
      evidence,
      ``,
      `## Requested Action`,
      `1. Re-review each flagged line item and denial code cited above against the controlling Evidence of Coverage and clinical documentation.`,
      `2. Reverse any contradictory or unsupported member cost-sharing / denial determinations and issue a corrected Explanation of Benefits (EOB).`,
      `3. Provide written clinical criteria and specific policy provisions for any portion not overturned within the statutory appeal window.`,
      ``,
      `---`,
      `_${PERSISTENT_DISCLAIMER}_`,
    ]
      .filter(Boolean)
      .join("\n");
  }

  if (kind === "hospital_dispute") {
    return [
      `# Provider / Hospital Billing Dispute Letter`,
      ``,
      `> **Notice:** ${PERSISTENT_DISCLAIMER}`,
      ``,
      `**To:** Patient Financial Services / Billing Compliance — ${facilityLabel}`,
      `**Account / Claim Reference:** \`${doc.id}\` | **Service Dates:** ${dateRange}`,
      `**Country of Care:** ${report.countryCode ?? "Unselected"} (${report.currency})`,
      ``,
      `## Request for Itemized Coding Audit & Balance Hold`,
      `Please place this account on temporary billing and collections hold while your coding compliance team reviews the itemized statement for services on ${dateRange}. Objective comparison against applicable public fee schedules and standard coding rules identified the entries below for review. Please explain each charge and send a corrected statement if a charge was entered in error.`,
      ``,
      aiNarrative ? `## Summary of Disputed Items\n${aiNarrative}\n` : "",
      evidence,
      ``,
      `## Requested Billing Corrections`,
      `1. Provide an itemized UB-04 / CMS-1500 or national equivalent coding audit addressing each flagged duplicate charge, bundled component, level-of-care code, or charge exceeding the cited schedule benchmark.`,
      `2. Verify whether the repeated or separately listed charges are appropriate and issue an adjusted statement if needed.`,
      `3. Confirm that no balance-billing occurs for contractual adjustments or bundled services.`,
      ``,
      `---`,
      `_${PERSISTENT_DISCLAIMER}_`,
    ]
      .filter(Boolean)
      .join("\n");
  }

  // state_regulator
  if (!isUS) {
    return [
      `# Regulator Complaint Routing Status`,
      ``,
      `> **Notice:** ${PERSISTENT_DISCLAIMER}`,
      ``,
      `**Country of Care:** ${report.countryCode ?? "Unselected"}`,
      `**Status:** Regulator routing unavailable for non-U.S. jurisdiction.`,
      ``,
      `Marrow has not verified an external insurance regulator filing destination for **${report.countryCode ?? "this jurisdiction"}**. Please use the **Hospital / Provider Billing Dispute Letter** alongside the evidence below to escalate through your local health ministry, ombudsman, or insurer complaint channel.`,
      ``,
      evidence,
      ``,
      `---`,
      `_${PERSISTENT_DISCLAIMER}_`,
    ].join("\n");
  }

  return [
    `# State Insurance Commissioner Complaint Packet`,
    ``,
    `> **Notice:** ${PERSISTENT_DISCLAIMER}`,
    ``,
    `**To:** State Department of Insurance — Consumer Services Division`,
    `**Insurer / Payer:** ${payerLabel} | **Claim ID:** \`${doc.id}\``,
    `**Facility:** ${facilityLabel} | **Service Dates:** ${dateRange}`,
    ``,
    `## Statement of Billing & Claim-Handling Discrepancy`,
    `This consumer complaint packet summarizes objective billing, coding, and claim-adjudication discrepancies identified on Claim \`${doc.id}\` (${dateRange}). The deterministic review flags ${report.flags.length} item(s) totaling **${fmtMoney(report.potentialDiscrepancyMinor, report.currency)}** against published CMS benchmarks, NCCI bundling edits, and X12 CARC standards.`,
    ``,
    aiNarrative ? `## Regulatory Summary\n${aiNarrative}\n` : "",
    evidence,
    ``,
    `## Relief Requested`,
    `1. Review whether the payer's claim adjudication and denial rationale complied with state prompt-pay, prudent-layperson emergency coverage, and fair claim settlement standards.`,
    `2. Direct the payer to complete a clinical re-review and issue a written explanation citing specific policy provisions.`,
    ``,
    `---`,
    `_${PERSISTENT_DISCLAIMER}_`,
  ]
    .filter(Boolean)
    .join("\n");
}
