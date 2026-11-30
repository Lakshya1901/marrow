"use client";

import { useMemo, useState, type Ref } from "react";
import type { FirebaseClientStatus } from "@/lib/firebase/client";
import { duplicateChargeKey, patientChargesToReview } from "@/lib/audit/engine";
import { formatBillAmount as money, getInsurancePaid, type InsuranceStatement } from "@/lib/bill-totals";
import { SITE } from "@/lib/site";
import sampleEob from "@/data/fixtures/duplicate-mri-eob.json";
import samplePolicies from "@/data/sample-policies.json";
import { buildSanitizedCloudPayload, runFeatureBLineTriage, type NanoAvailabilityState } from "@/lib/ai/hybrid-router";
import { redactClaimDocument, validatePolicyClauseForCloud, validatePreCloudRouteBPayload, validateSerializedOutboundPayload } from "@/lib/privacy/redactor";
import type { AiTriageResult, AuditFlag, AuditReport, ClaimDocument, ClaimLineItem, InferenceRouteSource } from "@/types/marrow";
import { InsuranceComparison } from "./InsuranceComparison";
import { InferenceRouteBadge } from "./InferenceRouteBadge";
import { measure } from "@/lib/firebase/perf";
import { ruleIds, saveReview, updateSavedReview, type SavedReview } from "@/lib/firebase/vault";
import { SaveReviewChecklist } from "./ReviewVault";
import { SessionTimings } from "./SessionTimings";
import { PacketExporter } from "./PacketExporter";
import { RedactionDiffViewer } from "./RedactionDiffViewer";

const flagText: Record<AuditFlag["ruleId"], { title: string; question: string }> = {
  RULE_1_DUPLICATE_CHARGE: { title: "A charge may appear twice", question: "Were both services performed, or was one entered twice?" },
  RULE_2_BENCHMARK_SPIKE: { title: "A charge is higher than a published rate", question: "Can you explain how this charge was set and check whether a lower rate applies?" },
  RULE_3_NCCI_UNBUNDLING: { title: "These charges may belong together", question: "Were these services supposed to be included in one charge?" },
  RULE_4_ER_ACUITY_MISMATCH: { title: "The emergency room charge needs a closer look", question: "What services or decisions led to this level of emergency room charge?" },
  RULE_5_WRONGFUL_DENIAL: { title: "An insurer declined a charge", question: "Why was this service denied, and what information would you need to review it again?" },
};
export const nanoStateLabels: Record<NanoAvailabilityState, string> = {
  available: "Ready",
  downloadable: "Available after a one-time download",
  downloading: "Downloading",
  unavailable: "Not available in this browser",
  checking: "Checking…",
};

const priority: AuditFlag["ruleId"][] = [
  "RULE_1_DUPLICATE_CHARGE", "RULE_3_NCCI_UNBUNDLING", "RULE_5_WRONGFUL_DENIAL", "RULE_2_BENCHMARK_SPIKE", "RULE_4_ER_ACUITY_MISMATCH",
];

function serviceDate(date: string) {
  return /^\d{4}-\d{2}-\d{2}$/.test(date) ? new Date(date + "T00:00:00Z").toLocaleDateString("en-US", { month: "long", day: "numeric", timeZone: "UTC" }) : "";
}

function ChargeTable({ lines, currency, flaggedIds = [] }: {
  lines: ClaimLineItem[];
  currency: string;
  flaggedIds?: string[];
}) {
  const includesShares = lines.some((line) => line.patientRespMinor != null);
  return (
    <table className="w-full table-fixed border-collapse text-left text-sm">
      <thead className="border-b border-rule text-muted">
        <tr>
          <th scope="col" className="w-1/2 py-2 pr-3 font-medium">Charge</th>
          <th scope="col" className="py-2 text-right font-medium">Billed</th>
          {includesShares && <th scope="col" className="py-2 pl-2 text-right font-medium">Your share</th>}
        </tr>
      </thead>
      <tbody className="divide-y divide-rule border-b border-rule">
        {lines.map((line) => (
          <tr key={line.id}>
            <th scope="row" className="py-3 pr-3 font-normal">
              <span className="block wrap-anywhere font-medium">{line.description || "Billed service"}</span>
              <span className="text-xs text-muted">Line {line.lineNumber}{flaggedIds.includes(line.id) ? " · Possible repeat" : ""}</span>
            </th>
            <td className="py-3 text-right tabular-nums">{money(line.billedMinor, currency)}</td>
            {includesShares && <td className="py-3 pl-2 text-right tabular-nums">{line.patientRespMinor == null ? "—" : money(line.patientRespMinor, currency)}</td>}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function ChargeBreakdown({ lines, currency }: { lines: ClaimLineItem[]; currency: string }) {
  const maxCharge = lines.reduce((max, line) => Math.max(max, Math.abs(line.billedMinor)), 0);
  const [showAll, setShowAll] = useState(false);
  const visibleLines = showAll ? lines : lines.slice(0, 8);
  return (
    <figure className="mt-7 border-y border-rule py-5" aria-labelledby="charge-breakdown">
      <figcaption id="charge-breakdown" className="text-lg font-medium">What makes up the bill</figcaption>
      <p className="mt-1 text-sm text-muted">Billed amounts by line. Longer bars show larger amounts.</p>
      <ol className="mt-4 space-y-3">
        {visibleLines.map((line) => (
          <li key={line.id}>
            <div className="flex items-baseline justify-between gap-3 text-sm">
              <span className="min-w-0 wrap-anywhere"><span className="mr-2 text-muted">{line.lineNumber}.</span>{line.description || "Billed service"}</span>
              <span className="shrink-0 font-medium tabular-nums">{money(line.billedMinor, currency)}{line.billedMinor < 0 && " credit"}</span>
            </div>
            <div aria-hidden="true" className="mt-1.5 h-2 overflow-hidden rounded-sm bg-sheet">
              <div className={`h-full rounded-sm ${line.billedMinor < 0 ? "bg-muted" : "bg-action"}`}
                style={{ width: `${maxCharge ? Math.abs(line.billedMinor) / maxCharge * 100 : 0}%` }} />
            </div>
          </li>
        ))}
      </ol>
      {lines.length > 8 && <button type="button" aria-expanded={showAll} onClick={() => setShowAll(!showAll)}
        className="mt-3 min-h-11 text-sm font-medium underline underline-offset-4">
        {showAll ? "Show fewer charges" : `Show all ${lines.length} charges in the chart`}
      </button>}
    </figure>
  );
}

export function BillReview({ claim, report, firebase, source, headingRef, nano, prepareReader, onPolicyChange, uploadedStatement }: {
  claim: ClaimDocument;
  uploadedStatement?: InsuranceStatement;
  report: AuditReport;
  firebase: FirebaseClientStatus | null;
  nano: { state: NanoAvailabilityState; percent: number; busy: boolean };
  prepareReader: () => void;
  onPolicyChange: (ids: string[], excerpt: string | undefined) => void;
  source: InferenceRouteSource | null;
  headingRef: Ref<HTMLHeadingElement>;
}) {
  const ai = firebase?.ai ?? null;
  const cloudHelp = firebase?.cloudHelpEnabled === true;
  const [allowOnline, setAllowOnline] = useState(false);
  const isStatementExample = claim.format === "sample" && claim.id === sampleEob.forBill;
  const [statement, setStatement] = useState<InsuranceStatement>(() => isStatementExample
    ? sampleEob
    : uploadedStatement ?? { patientShareMinor: null, paidMinor: null, confirmed: false });
  const [enteredHospitalShare, setEnteredHospitalShare] = useState<number | null>(null);
  const [policyIds, setPolicyIds] = useState(claim.policyClauseIds);
  const [excerpt, setExcerpt] = useState(claim.customPolicyClauseText ?? "");
  const knownIdentifiers = [...Object.values(claim.patient ?? {}), claim.payer?.claimNumber, claim.facility.street, claim.id]
    .filter((value): value is string => Boolean(value));
  const excerptCheck = excerpt.trim() ? validatePolicyClauseForCloud(excerpt, knownIdentifiers) : { valid: true, reason: undefined };
  const excerptIsApplied = (claim.customPolicyClauseText ?? "") === excerpt.trim();
  const policyClauses = samplePolicies.filter((policy) => claim.policyClauseIds.includes(policy.id)).map((policy) => policy.clauseText);
  if (claim.customPolicyClauseText?.trim()) policyClauses.push(claim.customPolicyClauseText.trim());
  const diff = useMemo(() => redactClaimDocument(claim), [claim]);
  const [triage, setTriage] = useState<{ report: AuditReport; result: AiTriageResult } | null>(null);
  const [explaining, setExplaining] = useState(false);
  const [failedTriage, setFailedTriage] = useState<{ report: AuditReport; message?: string } | null>(null);
  const onlineSummary = buildSanitizedCloudPayload(diff.redactedSummary, report);
  const draftingSummary = buildSanitizedCloudPayload(diff.redactedSummary, report, { policyClauses });
  const safeSummary = validatePreCloudRouteBPayload(diff.redactedSummary).valid && validateSerializedOutboundPayload(onlineSummary).valid;
  const safeDraft = safeSummary && validateSerializedOutboundPayload(draftingSummary).valid;
  const [copied, setCopied] = useState("");
  const [savedChecklistId, setSavedChecklistId] = useState<string | null>(null);
  const ranked = [...report.flags].sort((a, b) =>
    Number(b.evidenceStatus === "confirmed_evidence") - Number(a.evidenceStatus === "confirmed_evidence") ||
    priority.indexOf(a.ruleId) - priority.indexOf(b.ruleId),
  );
  const lead = ranked[0];
  const relevant = claim.lineItems.filter((line) => lead?.affectedLineIds.includes(line.id));
  const duplicate = lead?.ruleId === "RULE_1_DUPLICATE_CHARGE" ? relevant[0] : undefined;
  const originalCharge = duplicate && claim.lineItems.find((line) =>
    duplicateChargeKey(line) === duplicateChargeKey(duplicate),
  );
  const evidence = originalCharge ? [originalCharge, ...relevant] : relevant;
  const comparison = report.lineComparisons.find((line) => lead?.affectedLineIds.includes(line.lineId))?.benchmark;
  const denial = lead?.ruleId === "RULE_5_WRONGFUL_DENIAL";
  const recipient = denial ? "your insurer" : "the billing office";
  const finding = lead ? flagText[lead.ruleId] : null;
  const date = duplicate ? serviceDate(duplicate.serviceDate) : "";
  const isCombinedExample = claim.format === "sample" && claim.id === "sample-combined-review";
  const overview = isCombinedExample
    ? "In this fictional example, Casey receives one hospital statement for three visits. A knee MRI appears twice, two blood tests may already be included in a panel, and insurance denied a brain MRI."
    : isStatementExample
      ? "In this fictional example, Casey’s hospital statement lists one knee MRI twice. The insurer’s explanation of benefits shows a lower amount due."
      : null;
  const summary = duplicate
    ? `The bill lists the same service ${evidence.length === 2 ? "twice" : `${evidence.length} times`}${date ? ` on ${date}` : ""}.`
    : lead?.ruleId === "RULE_2_BENCHMARK_SPIKE" && comparison?.totalBenchmarkMinor != null && relevant[0]
      ? `The billed charge is ${money(relevant[0].billedMinor, claim.currency)}. The published ${comparison.amountMeaning === "fee_range" ? "upper benchmark" : "benchmark"} is ${money(comparison.amountMeaning === "fee_range" ? comparison.rangeMaxMinor ?? comparison.totalBenchmarkMinor : comparison.totalBenchmarkMinor, claim.currency)}.`
      : denial && lead?.evidenceStatus === "missing_evidence"
        ? "The bill shows a denial. We need the policy terms to tell whether the plan should cover this charge."
        : lead?.evidenceStatus === "missing_evidence"
          ? "The bill doesn’t include enough detail to assess this charge."
          : null;
  const patientShare = claim.patientResponsibilityMinor ?? enteredHospitalShare;
  const statementGap = statement.confirmed && statement.patientShareMinor != null && patientShare != null
    ? patientShare - statement.patientShareMinor : null;
  const chargesToReview = patientChargesToReview(claim, report);
  const estimate = chargesToReview?.total ?? null;
  const savings = estimate != null && (patientShare == null || estimate <= patientShare) ? estimate : null;
  const billedReviewLines = report.lineComparisons.filter((line) => line.reviewableDiscrepancyMinor > 0);
  const billedReviewTotal = savings == null && claim.currency !== "XXX"
    ? billedReviewLines.reduce((sum, line) => sum + line.reviewableDiscrepancyMinor, 0) : 0;
  const showDuplicateOnly = chargesToReview?.amounts.length === 1 && chargesToReview.amounts[0].line.id === duplicate?.id;
  const savingsPercent = savings && patientShare ? (savings / patientShare) * 100 : null;
  const fullBill = report.totalBilledMinor;
  const insurancePaid = statement.paidMinor ?? getInsurancePaid(claim);
  const allocatedShare = savings == null && statement.confirmed ? statement.patientShareMinor ?? patientShare : patientShare;
  const showFullBill = !claim.extractionIncomplete?.isIncomplete && allocatedShare != null && allocatedShare >= 0 &&
    fullBill > 0 && insurancePaid != null && insurancePaid >= 0 && insurancePaid + allocatedShare <= fullBill;
  const billedCharges = claim.lineItems.filter((line) => line.billedMinor > 0);
  const flaggedLineIds = new Set(report.flags.flatMap((flag) => flag.affectedLineIds));
  const useChargeCount = billedCharges.length === 0;
  const chartLines = useChargeCount ? claim.lineItems : billedCharges;
  const chartLineValue = (line: ClaimLineItem) => useChargeCount ? 1 : line.billedMinor;
  const chartLineTotal = chartLines.reduce((sum, line) => sum + chartLineValue(line), 0);
  const flaggedTotal = chartLines.reduce((sum, line) => sum + (flaggedLineIds.has(line.id) ? chartLineValue(line) : 0), 0);
  const showAllocation = showFullBill || savingsPercent != null;
  const chartTotal = showFullBill ? fullBill : savingsPercent != null ? patientShare ?? 0 : chartLineTotal;
  const chartSegments = (showAllocation ? [
    { label: "Paid by insurance", amount: showFullBill ? insurancePaid : null, color: "bg-[#86749c]" },
    { label: "Adjustments or amounts to reconcile", amount: showFullBill ? fullBill - allocatedShare - insurancePaid : null, color: "bg-rule" },
    { label: "Potential savings", amount: savings, color: "bg-action" },
    { label: savingsPercent != null ? "Your share after potential savings" : statement.confirmed ? "Your share on the insurer statement" : "Your share",
      amount: (allocatedShare ?? 0) - (savings ?? 0), color: "bg-[#9eae99]" },
  ] : [
    { label: "Charges flagged for review", amount: flaggedTotal, color: "bg-action" },
    { label: "Other charges read", amount: chartLineTotal - flaggedTotal, color: "bg-[#9eae99]" },
  ]).filter((segment): segment is { label: string; amount: number; color: string } => segment.amount != null && segment.amount > 0);
  const question = isCombinedExample && duplicate
    ? "I had one knee MRI. Can you check why it appears on lines 1 and 3, and confirm what I owe?"
    : duplicate
      ? `Can you check why the same service appears on lines ${evidence.map((line) => line.lineNumber).join(", ")} and confirm what I owe?`
      : finding?.question ?? "Can you send me an itemized bill and explain the charges I’m responsible for?";
  const remainingFindings = ranked.slice(1).filter((flag) =>
    flag.ruleId !== lead?.ruleId || !flag.affectedLineIds.every((id) => lead.affectedLineIds.includes(id)),
  );
  const findingGroups = [...new Set(remainingFindings.map((flag) => flag.ruleId))];
  const comparisonText = statementGap != null && statementGap > 0 && patientShare != null && statement.patientShareMinor != null
    ? `The hospital statement asks for ${money(patientShare, claim.currency)}. My insurer’s explanation of benefits says I owe ${money(statement.patientShareMinor, claim.currency)} for the same charges. Please reconcile the ${money(statementGap, claim.currency)} difference and confirm my balance in writing.`
    : "";
  const opening = [comparisonText, duplicate ? summary : null, question].filter(Boolean).join("\n\n");

  const checklist: Omit<SavedReview, "updatedAtMs"> = {
    title: "Medical bill checklist",
    currency: /^[A-Z]{3}$/.test(claim.currency) ? claim.currency : "XXX",
    potentialSavingsMinor: savings != null && savings <= 100_000_000 ? savings : null,
    countryCode: claim.countryCode,
    ruleIds: ruleIds.filter((id) => report.flags.some((flag) => flag.ruleId === id)),
    lineCount: Math.max(1, claim.lineItems.length),
    resolutionStatus: "reviewing",
  };

  async function saveChecklist() {
    if (savedChecklistId) return savedChecklistId;
    if (!firebase?.app) throw new Error("Firebase is unavailable.");
    const id = await saveReview(firebase.app, { ...checklist, updatedAtMs: Date.now() });
    setSavedChecklistId(id);
    return id;
  }

  /** Records the portal submission on the saved checklist, saving one first if needed. */
  async function markSubmitted() {
    if (!firebase?.app) throw new Error("Firebase is unavailable.");
    const id = await saveChecklist();
    await updateSavedReview(firebase.app, id, "appeal_sent");
  }

  async function explain() {
    setExplaining(true);
    setFailedTriage(null);
    setTriage(null);
    try {
      const response = await measure("marrow_feature_b_hybrid", () => runFeatureBLineTriage(ai, diff.redactedSummary, report, cloudHelp && allowOnline, firebase?.cloudModelName));
      if (response.ok && response.result) setTriage({ report, result: response.result });
      else setFailedTriage({ report, message: {
        access: "Firebase could not authorize this AI request.",
        quota: "Firebase AI has reached a usage limit.",
        model: "The selected online model is unavailable.",
        local: "Gemini Nano could not run in this browser.",
        other: undefined,
      }[response.failure ?? "other"] });
    } catch {
      setFailedTriage({ report });
    } finally {
      setExplaining(false);
    }
  }

  async function copyQuestion() {
    try {
      await navigator.clipboard.writeText(question);
      setCopied("Question copied");
    } catch {
      setCopied("Select the question above to copy it.");
    }
  }

  const visibleTriage = triage?.report === report ? triage?.result : null;
  const processingSource = visibleTriage?.inferenceSource ?? source ?? "deterministic";
  return (
    <section aria-label="Bill review">
      <div className="mb-4 flex flex-wrap items-center gap-3 text-sm text-muted">
        <span>{claim.format === "sample" ? "Example bill" : "Your bill review"}</span>
        {source && <InferenceRouteBadge source={source} />}
      </div>
      <h1 tabIndex={-1} ref={headingRef} className="marrow-heading max-w-[24ch] text-balance text-4xl leading-[1.08] sm:text-[3.5rem]">
        {isStatementExample ? "One scan. Two charges. $490 in question." : isCombinedExample ? claim.title : finding?.title ?? (claim.extractionIncomplete?.isIncomplete ? "We reviewed part of your bill" : claim.extractionMethod === "local_ocr" ? "Charges read from your scan" : "No issues found in the checks we could run")}
      </h1>
      {(overview || summary) && <p className="mt-4 max-w-[63ch] text-lg leading-relaxed">{overview || summary}</p>}
      {claim.extractionMethod === "local_ocr" && <p className="mt-3 text-sm leading-relaxed text-muted">
        Read on this device. Check the scanned amounts and codes against your original before using the results.
        {claim.lineItems.some((line) => !line.cptCode || !line.serviceDate) && " Some checks require a service code and date."}
      </p>}
      {claim.extractionIncomplete?.isIncomplete && <p className="mt-3 text-sm leading-relaxed text-muted">We could only read part of this bill. The findings cover the charges we could read.</p>}

      {claim.format !== "edi_835" && <InsuranceComparison currency={claim.currency} hospitalShare={patientShare} hospitalShareFromBill={claim.patientResponsibilityMinor ?? null} statement={statement}
        onChange={(next, hospitalShare) => { setStatement(next); setEnteredHospitalShare(hospitalShare); }} />}

      {claim.lineItems.some((line) => line.carcCodes.includes("PR-242")) && <p className="mb-4 text-sm leading-relaxed text-muted">
        The insurer used code PR-242. Ask the insurer to verify the provider’s network status and explain the amount assigned to you.
      </p>}
      <figure className="mt-6 bg-sheet p-5 sm:p-7" aria-labelledby="bill-visual">
        <figcaption>
          <p id="bill-visual" className="text-sm font-semibold">Potential savings</p>
          {billedReviewTotal > 0 && <p className="mt-2 text-sm text-muted">Billed charges to review</p>}
          <p id="potential-savings" className={`marrow-amount mt-1 ${savings == null && billedReviewTotal === 0 ? "text-3xl sm:text-4xl" : "text-5xl sm:text-6xl"}`}>
            {savings == null && billedReviewTotal === 0 ? "Estimate unavailable" : money(savings ?? billedReviewTotal, claim.currency)}
          </p>
          <p className="mt-2 max-w-[55ch] text-sm leading-relaxed text-muted">
            {savings == null
              ? billedReviewTotal > 0
                ? "Your insurer’s line-by-line amounts are needed to estimate how much you personally could save."
                : "The available bill details don’t support a savings estimate yet. You can still review the charges below."
              : showDuplicateOnly
                ? "This is your share of the possible duplicate. You could avoid it if the billing office confirms and removes the charge."
                : isCombinedExample
                  ? "This is the most Casey could save if all four listed charges are corrected. The brain MRI makes up most of the estimate and depends on the insurer’s appeal decision."
                  : "You could save up to this amount if your doctor’s office, hospital, or insurer confirms and corrects the flagged charges."}
          </p>
        </figcaption>
        <div className="mt-5 border-t border-rule pt-4">
          <p className="text-sm font-medium">
            {savingsPercent != null && patientShare != null
              ? <><strong>{savingsPercent.toFixed(1)}%</strong> potential savings on your {money(patientShare, claim.currency)} share</>
              : "Savings percentage unavailable"}
          </p>
          <p className="mt-1 text-sm text-muted">
            {showFullBill ? `Full bill before insurance and adjustments · ${money(fullBill, claim.currency)}`
              : showAllocation ? "This bar covers the share listed on the bill."
              : useChargeCount ? `Lines reviewed · ${chartTotal}`
              : `Charges shown in this bar · ${money(chartTotal, claim.currency)}`}
          </p>
          {chartTotal > 0 && <>
            <div className="my-3 flex h-5 overflow-hidden rounded-sm" aria-hidden="true">
              {chartSegments.map(({ label, amount, color }) => <span key={label} className={color} style={{ width: `${amount / chartTotal * 100}%` }} />)}
            </div>
            <ul className="grid gap-2 text-sm text-muted sm:grid-cols-2">
              {chartSegments.map(({ label, amount, color }) => <li key={label} className="flex items-baseline gap-2">
                <span className={`size-2.5 shrink-0 ${color}`} aria-hidden="true" />
                <span>{label} · <strong className="font-medium tabular-nums text-ink">{!showAllocation && useChargeCount ? amount : money(amount, claim.currency)}</strong></span>
              </li>)}
            </ul>
          </>}
        </div>
        <details open={isCombinedExample || undefined} className="mt-4 text-sm">
          <summary className="cursor-pointer font-medium">See the charges included</summary>
          {savings != null && chargesToReview ? <ul className="mt-2 space-y-1">
            {chargesToReview.amounts.map(({ line, amount }) => <li key={line.id} className="flex justify-between gap-3">
              <span>Line {line.lineNumber} · {line.description}</span><span className="shrink-0 tabular-nums">{money(amount, claim.currency)}</span>
            </li>)}
          </ul> : billedReviewTotal > 0 ? <ul className="mt-2 space-y-1">
            {billedReviewLines.map((line) => <li key={line.lineId} className="flex justify-between gap-3">
              <span>Line {line.lineNumber} · {line.description}</span><span className="shrink-0 tabular-nums">{money(line.reviewableDiscrepancyMinor, claim.currency)}</span>
            </li>)}
          </ul> : <p className="mt-2 text-muted">
            See the itemized chart below for the billed charges. Any amounts flagged for review are billed amounts.
          </p>}
          {isCombinedExample && <div className="mt-3 space-y-2 leading-relaxed text-muted">
            <p>Ask the billing office to verify the repeat scan and explain whether the calcium and potassium tests were billed separately for a reason.</p>
            <p>Ask the insurer for the reason it denied the brain MRI. Check the denial against the actual policy and the clinician’s records before appealing.</p>
            <p>The emergency room charge is worth asking about separately. A published benchmark can help frame that question. The estimate excludes the emergency room charge.</p>
          </div>}
        </details>
      </figure>

      <dl className="my-6 flex flex-wrap gap-x-10 gap-y-3 border-t border-rule pt-4">
        <div>
          <dt className="text-sm text-muted">{claim.extractionIncomplete?.isIncomplete ? "Charges we could read" : "Full bill before insurance and adjustments"}</dt>
          <dd className="mt-0.5 text-xl font-medium tabular-nums">{money(report.totalBilledMinor, claim.currency)}</dd>
        </div>
        {claim.patientResponsibilityMinor != null && <div>
          <dt className="text-sm text-muted">Your share listed on the statement</dt>
          <dd className="mt-0.5 text-xl font-medium tabular-nums">{money(claim.patientResponsibilityMinor, claim.currency)}</dd>
        </div>}
      </dl>

      <div className={evidence.length ? "grid items-start gap-7 md:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]" : "max-w-xl"}>
        {evidence.length > 0 && (
          <section aria-labelledby="review-charges">
            <h2 id="review-charges" className="mb-2 text-lg font-medium">{duplicate ? "The matching charges" : "Charges to ask about"}</h2>
            {isCombinedExample && duplicate && <p className="mb-2 text-sm text-muted">Both charges list {date} as the date of care.</p>}
            <ChargeTable lines={evidence} currency={claim.currency} flaggedIds={duplicate ? lead?.affectedLineIds : undefined} />
          </section>
        )}
        <section className="bg-sheet p-5 sm:p-6" aria-labelledby="review-action">
          <h2 id="review-action" className="text-base font-semibold">What to ask {recipient}</h2>
          <p className="mt-3 leading-relaxed">{question}</p>
          {report.flags.length > 0 && <details className="mt-3 text-sm">
            <summary className="cursor-pointer py-2 font-medium text-action">Explain with Firebase AI</summary>
            {cloudHelp && <label className="my-2 flex items-start gap-2">
              <input type="checkbox" checked={allowOnline} onChange={(event) => setAllowOnline(event.target.checked)} className="mt-1 accent-action" />
              Allow online fallback using the reviewed billing summary
            </label>}
            {cloudHelp && <details className="my-2">
              <summary className="cursor-pointer py-1 text-action">Preview what Firebase may receive</summary>
              {safeSummary ? <pre className="max-h-52 overflow-auto bg-paper p-3 text-xs">{onlineSummary}</pre> : <p className="text-muted">The privacy check blocked this summary.</p>}
            </details>}
            <button type="button" onClick={() => void explain()} disabled={!ai || !safeSummary || explaining}
              className="min-h-11 font-medium text-action underline underline-offset-4 disabled:text-muted">{explaining ? "Explaining…" : cloudHelp && allowOnline ? "Explain with hybrid AI" : "Explain on this device"}</button>
            <p className="text-xs text-muted">Gemini Nano can explain findings on supported Chrome desktop devices.</p>
          </details>}
          {visibleTriage && <div className="my-4 space-y-2 text-sm"><InferenceRouteBadge source={visibleTriage.inferenceSource} /><p>{visibleTriage.summary}</p></div>}
          {failedTriage?.report === report && <p role="status" className="mt-3 text-sm text-muted">{failedTriage.message ?? "An AI explanation is unavailable."} You can still review the matching charges and prepare a message.</p>}
          <a href="#resolve-bill" className="mt-4 inline-flex min-h-11 items-center rounded-sm bg-action px-4 text-sm font-semibold text-paper hover:bg-action-hover">
            Start resolving this bill
          </a>
          <button type="button" onClick={() => void copyQuestion()} className="ml-3 min-h-11 text-sm font-medium underline underline-offset-4">
            Copy my question
          </button>
          <span role="status" className="ml-3 text-sm text-muted">{copied}</span>
        </section>
      </div>

      <section id="resolve-bill" className="mt-8 scroll-mt-5" aria-labelledby="resolve-title">
        <h2 id="resolve-title" className="marrow-heading text-3xl">Take the next step</h2>
        <SaveReviewChecklist app={firebase?.app ?? null} checklist={checklist} savedId={savedChecklistId} onSave={saveChecklist} />
        <PacketExporter key={claim.id} onMarkSubmitted={firebase?.app ? markSubmitted : undefined} cloudModelName={firebase?.cloudModelName} claim={claim} report={report} ai={cloudHelp && safeDraft ? ai : null} evidenceLineIds={evidence.map((line) => line.id)} initialKind={denial ? "insurer_appeal" : "hospital_dispute"} opening={opening} policyClauses={policyClauses} cloudPreview={draftingSummary} />
        {claim.countryCode === "US" && <details className="mt-3 text-sm">
          <summary className="w-fit cursor-pointer py-2 font-medium">Get help with a hospital bill</summary>
          <p className="mb-2 text-muted">Ask for an itemized bill, compare it with your insurer’s statement and request a written explanation for charges you dispute. If the bill is unaffordable, ask the hospital for its financial assistance policy.</p>
          <div className="flex flex-wrap gap-x-4">
            <a href={SITE.cmsBill} target="_blank" rel="noreferrer" className="text-action underline">CMS guide to checking a bill</a>
            <a href={SITE.dollarFor} target="_blank" rel="noreferrer" className="text-action underline">Check hospital financial assistance with Dollar For</a>
          </div>
        </details>}
        <details className="mt-3 text-sm">
          <summary className="w-fit cursor-pointer py-2 font-medium">Insurance policy clause (optional)</summary>
          <p className="mb-3 text-muted">Choose a sample clause only if it reflects your plan, or paste an excerpt to use when you request online wording. The local audit matches the listed policy rules.</p>
          <fieldset className="space-y-2">
            <legend className="mb-1 font-medium">Sample coverage rules</legend>
            {samplePolicies.map((policy) => <label key={policy.id} className="flex items-start gap-2">
              <input type="checkbox" className="mt-1 accent-action" checked={policyIds.includes(policy.id)}
                onChange={(event) => setPolicyIds(event.target.checked ? [...policyIds, policy.id] : policyIds.filter((id) => id !== policy.id))} />
              {policy.title}
            </label>)}
          </fieldset>
          <label htmlFor="policy-excerpt" className="mt-4 block font-medium">Coverage excerpt without personal details</label>
          <textarea id="policy-excerpt" rows={3} maxLength={4000} value={excerpt} onChange={(event) => setExcerpt(event.target.value)}
            className="mt-1 block w-full rounded-sm border border-rule bg-paper p-3" />
          {!excerptCheck.valid && <p role="status" className="mt-2 text-muted">{excerptCheck.reason}</p>}
          <button type="button" disabled={!excerptCheck.valid} className="mt-2 min-h-11 underline underline-offset-4 disabled:no-underline"
            onClick={() => onPolicyChange(policyIds, excerpt.trim() || undefined)}>Apply coverage terms</button>
          {excerptIsApplied && policyIds.length === claim.policyClauseIds.length && policyIds.every((id) => claim.policyClauseIds.includes(id)) &&
            (policyIds.length > 0 || excerpt.trim()) && <p role="status" className="text-muted">Coverage terms applied.</p>}
        </details>
      </section>
      <details className="mt-4 border-t border-rule pt-3">
        <summary className="cursor-pointer py-2 font-medium">View all charges ({claim.lineItems.length})</summary>
        <ChargeTable lines={claim.lineItems} currency={claim.currency} flaggedIds={duplicate ? lead?.affectedLineIds : undefined} />
      </details>
      {findingGroups.length > 0 && <details className="mt-3 border-t border-rule pt-3">
        <summary className="cursor-pointer py-2 font-medium">Other things to check ({findingGroups.length})</summary>
        <ul className="divide-y divide-rule text-sm">{findingGroups.map((ruleId) => {
          const lineNumbers = claim.lineItems
            .filter((line) => remainingFindings.some((flag) => flag.ruleId === ruleId && flag.affectedLineIds.includes(line.id)))
            .map((line) => line.lineNumber);
          return <li key={ruleId} className="py-3">
            <strong>{flagText[ruleId].title}</strong>
            {lineNumbers.length > 0 && <span className="ml-2 text-muted">{lineNumbers.length === 1 ? "Line" : "Lines"} {lineNumbers.join(", ")}</span>}
            <p className="mt-1 text-muted">{flagText[ruleId].question}</p>
          </li>;
        })}</ul>
      </details>}
      <ChargeBreakdown lines={claim.lineItems} currency={claim.currency} />
      <details className="mt-3 pt-2">
        <summary className="cursor-pointer py-2 font-medium">How we checked</summary>
        <dl className="my-3 grid gap-x-8 gap-y-3 text-sm sm:grid-cols-2">
          <div><dt className="font-medium">Processing</dt><dd><InferenceRouteBadge source={processingSource} /></dd></div>
          <div><dt className="font-medium">App Check</dt><dd className="text-muted">{!firebase ? "Checking…" : firebase.appCheckActive ? (firebase.appCheckMode === "localhost_debug" ? "Active (local testing token)" : "Active (reCAPTCHA Enterprise)") : "Not set up, so online AI is off"}</dd></div>
          <div><dt className="font-medium">Price flag threshold</dt><dd className="text-muted">Flags charges over {report.multiplierThreshold}× the published rate · {firebase?.remoteConfigLoaded ? "set in Remote Config" : "default setting"}</dd></div>
          <div><dt className="font-medium">Gemini Nano on this device</dt><dd className="text-muted">{nanoStateLabels[nano.state]}{nano.busy && ` · ${nano.percent}%`}</dd></div>
        </dl>
        <SessionTimings />
        {(nano.state === "downloadable" || nano.state === "downloading" || nano.busy) &&
          <button type="button" disabled={nano.busy} onClick={prepareReader}
            className="min-h-11 text-sm font-medium underline underline-offset-4 disabled:no-underline">Prepare private device reader (Gemini Nano)</button>}
        {nano.busy && <p role="status" className="text-sm text-muted">Preparing private reader · {nano.percent}%</p>}
        <p className="my-2 text-sm leading-relaxed text-muted">
          {report.benchmarkedLineCount ? `We found a published rate for ${report.benchmarkedLineCount} of ${claim.lineItems.length} charges.` : "We couldn’t find a comparable published rate for these charges."}
        </p>
        {report.lineComparisons.some((line) => line.benchmark.matched) && (
          <ul className="divide-y divide-rule text-sm">
            {report.lineComparisons.filter((line) => line.benchmark.matched).map((line) => (
              <li key={line.lineId} className="py-2">Line {line.lineNumber} · {line.benchmark.amountMeaning === "fee_range" ? "Upper benchmark" : "Published rate"} {money(line.benchmark.totalBenchmarkMinor ?? 0, claim.currency)}</li>
            ))}
          </ul>
        )}
        {report.scheduleProvenance.map((entry) => <p key={entry.releaseId} className="my-2 text-sm text-muted">
          <a href={entry.sourceUrl} target="_blank" rel="noreferrer" className="text-action underline">{entry.scheduleName}</a> · {entry.releaseId} · {entry.effectivePeriod}{entry.isBundledSnapshot ? " · Saved release" : ""}
        </p>)}
        <details className="my-3">
          <summary className="cursor-pointer py-2 text-sm text-action">Technical details</summary>
          <p className="py-2 text-sm text-muted">Review score {report.riskScore} out of 100 (higher means more to check)</p>
          <ul className="space-y-2 text-sm text-muted">{report.flags.map((flag) => <li key={flag.id}>
            {claim.lineItems.filter((line) => flag.affectedLineIds.includes(line.id)).map((line) => `Line ${line.lineNumber}`).join(", ")} — {flag.forensicSummary}
          </li>)}</ul>
        </details>
      </details>
      <details className="mt-3 border-t border-rule pt-3">
        <summary className="cursor-pointer py-2 font-medium text-ink">How we protect your details</summary>
        <p className="my-3 text-sm text-muted">Your original bill and insurer comparison stay in this session. Marrow has no insurer access or sharing link. Online AI is optional and uses the validated billing fields shown below.</p>
        <RedactionDiffViewer diff={diff} />
        <details className="my-3 text-sm">
          <summary className="w-fit cursor-pointer py-2 font-medium">Inspect exact online summary</summary>
          {safeSummary ? <pre className="max-h-64 overflow-auto border border-rule bg-sheet p-3 text-xs">{onlineSummary}</pre>
            : <p className="text-muted">The privacy check blocked this summary. No explanation request is sent.</p>}
          {policyClauses.length > 0 && <details className="mt-2">
            <summary className="w-fit cursor-pointer py-2 font-medium">Inspect wording request with coverage terms</summary>
            {safeDraft ? <pre className="max-h-64 overflow-auto border border-rule bg-sheet p-3 text-xs">{draftingSummary}</pre>
              : <p className="text-muted">The privacy check blocked the wording request.</p>}
          </details>}
        </details>
      </details>
    </section>
  );
}
