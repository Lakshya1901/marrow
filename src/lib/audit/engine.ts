import carcRarcData from "@/data/carc-rarc.json";
import ncciPairsData from "@/data/ncci-pairs.json";
import samplePoliciesData from "@/data/sample-policies.json";
import type {
  AuditFlag,
  AuditReport,
  BenchmarkMatch,
  CarcRarcEntry,
  ClaimDocument,
  ClaimLineItem,
  LineAuditComparison,
  NcciPairEntry,
  PolicyClause,
  PricingRateEntry,
  PricingScheduleSnapshot,
} from "@/types/marrow";

export const AUDIT_DISCLAIMER =
  "For informational billing analysis only; not legal or medical advice.";

const REPEAT_MODIFIERS = new Set(["59", "76", "91"]);
const NCCI_OVERRIDE_MODIFIERS = new Set(["59", "XE", "XS", "XP", "XU"]);

const LOW_ACUITY_ICD10_PREFIXES = [
  "J00",
  "J02.9",
  "J06.9",
  "J30.1",
  "J30.9",
  "R05.1",
  "R05.9",
  "H10.9",
  "L23.9",
  "S00",
  "S60",
  "S80",
  "S90",
  "Z00.00",
  "Z02",
  "Z76.0",
];

function isLowAcuityIcd10(code: string): boolean {
  const norm = code.trim().toUpperCase();
  return LOW_ACUITY_ICD10_PREFIXES.some(
    (prefix) => norm === prefix || norm.startsWith(`${prefix}.`) || (prefix.length === 3 && norm.startsWith(prefix)),
  );
}

function isDateWithinPeriod(dateIso: string, startIso: string, endIso: string): boolean {
  if (!dateIso || !startIso || !endIso) return false;
  return dateIso >= startIso && dateIso <= endIso;
}

export function patientChargesToReview(claim: ClaimDocument, report: AuditReport) {
  if (claim.currency === "XXX") return null;
  const linesById = new Map(claim.lineItems.map(line => [line.id, line]));
  const amounts = [];
  for (const comparison of report.lineComparisons) {
    if (comparison.reviewableDiscrepancyMinor <= 0) continue;
    const line = linesById.get(comparison.lineId);
    if (!line || line.patientRespMinor == null || !Number.isSafeInteger(line.patientRespMinor) ||
      line.patientRespMinor < 0 || line.patientRespMinor > line.billedMinor) return null;
    const amount = Math.min(comparison.reviewableDiscrepancyMinor, line.patientRespMinor);
    if (amount > 0) amounts.push({ line, amount });
  }
  const total = amounts.reduce((sum, entry) => sum + entry.amount, 0);
  if (!total || (claim.patientResponsibilityMinor != null && total > claim.patientResponsibilityMinor)) return null;
  return { total, amounts };
}

export function duplicateChargeKey(line: ClaimLineItem): string | null {
  const date = line.serviceDate.trim();
  if (!date) return null;
  const code = line.cptCode.trim().toUpperCase();
  if (code) return JSON.stringify([date, "code", code]);
  const description = line.description.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
  if (!description || /^(?:billed service|service|unknown)$/.test(description)) return null;
  return JSON.stringify([date, "description", description]);
}

function formatMoney(minor: number, currency: string): string {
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

function findBestRateForLine(
  line: ClaimLineItem,
  claim: ClaimDocument,
  schedules: PricingScheduleSnapshot[],
): { match: BenchmarkMatch; schedule?: PricingScheduleSnapshot } {
  if (!claim.countryCode) {
    return {
      match: {
        matched: false,
        countryCode: null,
        currency: claim.currency,
        reasonIfUnbenchmarked:
          claim.countryResolution === "ambiguous"
            ? "Conflicting facility country evidence; select Country of care"
            : "Country of care unselected",
      },
    };
  }

  const countrySchedules = schedules.filter(
    (s) => s.countryCode === claim.countryCode && s.verifiedFromOfficialRelease,
  );

  if (countrySchedules.length === 0) {
    return {
      match: {
        matched: false,
        countryCode: claim.countryCode,
        currency: claim.currency,
        reasonIfUnbenchmarked: "Pricing unavailable for this country",
      },
    };
  }

  const codeUpper = line.cptCode.trim().toUpperCase();

  // Prefer laboratory/CLFS schedule when line setting is laboratory or code is in CLFS
  const candidateMatches: Array<{ rate: PricingRateEntry; schedule: PricingScheduleSnapshot; score: number }> = [];

  for (const sched of countrySchedules) {
    if (sched.currency !== claim.currency) continue;
    if (sched.requiresSchemeDetail && claim.requiresSchemeDetail?.selectedValue !== sched.requiresSchemeDetail.options[0]) continue;
    for (const rate of sched.rates) {
      if (rate.code.toUpperCase() !== codeUpper || !isDateWithinPeriod(line.serviceDate, rate.effectiveStart, rate.effectiveEnd)) continue;
      let score = 0;
      if (line.setting === "laboratory" && rate.setting === "laboratory") score += 30;
      if (line.setting === rate.setting) score += 20;
      if (rate.scheduleId === "US_CMS_CLFS" && line.setting === "laboratory") score += 25;
      candidateMatches.push({ rate, schedule: sched, score });
    }
  }

  if (candidateMatches.length === 0) {
    const currencyMismatch = countrySchedules.every((s) => s.currency !== claim.currency);
    return {
      match: {
        matched: false,
        countryCode: claim.countryCode,
        currency: claim.currency,
        reasonIfUnbenchmarked: currencyMismatch
          ? `Currency mismatch (${claim.currency} bill vs ${countrySchedules[0].currency} schedule)`
          : `No comparable effective rate for ${codeUpper} under ${claim.countryCode} schedule`,
      },
    };
  }

  candidateMatches.sort((a, b) => b.score - a.score);
  const { rate, schedule } = candidateMatches[0];

  // Respect facility vs non-facility payment variant when available
  let chosenUnitMinor = rate.unitRateMinor;
  let chosenSetting: string = rate.setting;
  if (line.setting === "facility" && typeof rate.facilityRateMinor === "number" && rate.facilityRateMinor > 0) {
    chosenUnitMinor = rate.facilityRateMinor;
    chosenSetting = "facility";
  } else if (
    line.setting === "non_facility" &&
    typeof rate.nonFacilityRateMinor === "number" &&
    rate.nonFacilityRateMinor > 0
  ) {
    chosenUnitMinor = rate.nonFacilityRateMinor;
    chosenSetting = "non_facility";
  }

  const units = Math.max(1, line.units);
  const totalBenchmarkMinor = Math.round(chosenUnitMinor * units);

  return {
    schedule,
    match: {
      matched: true,
      countryCode: schedule.countryCode,
      currency: schedule.currency,
      scheduleId: schedule.scheduleId,
      scheduleName: schedule.scheduleName,
      releaseId: rate.releaseId || schedule.releaseId,
      effectivePeriod: `${rate.effectiveStart} to ${rate.effectiveEnd}`,
      sourceUrl: rate.sourceUrl || schedule.sourceUrl,
      locality: rate.locality,
      setting: chosenSetting,
      unitRateMinor: chosenUnitMinor,
      rangeMinMinor: typeof rate.rangeMinMinor === "number" ? Math.round(rate.rangeMinMinor * units) : undefined,
      rangeMaxMinor: typeof rate.rangeMaxMinor === "number" ? Math.round(rate.rangeMaxMinor * units) : undefined,
      totalBenchmarkMinor,
      amountMeaning: rate.amountMeaning,
    },
  };
}

export interface AuditEngineOptions {
  schedules?: PricingScheduleSnapshot[];
  multiplierThreshold?: number;
  nowIso?: string;
}

export function runDeterministicAudit(
  claim: ClaimDocument,
  options: AuditEngineOptions = {},
): AuditReport {
  const schedules = options.schedules ?? [];
  const multiplierThreshold =
    typeof options.multiplierThreshold === "number" && Number.isFinite(options.multiplierThreshold) && options.multiplierThreshold > 1
      ? options.multiplierThreshold
      : 3.0;
  const generatedAtIso = options.nowIso ?? new Date().toISOString();

  const ncciPairs = ncciPairsData as NcciPairEntry[];
  const carcRarcList = carcRarcData as CarcRarcEntry[];
  const seededPolicies = samplePoliciesData as PolicyClause[];

  const carcLookup = new Map<string, CarcRarcEntry>();
  for (const entry of carcRarcList) {
    carcLookup.set(entry.code.toUpperCase(), entry);
  }

  const lineMatches = new Map<string, BenchmarkMatch>();
  const usedSchedules = new Map<string, PricingScheduleSnapshot>();

  for (const line of claim.lineItems) {
    const { match, schedule } = findBestRateForLine(line, claim, schedules);
    lineMatches.set(line.id, match);
    if (schedule && match.matched) {
      usedSchedules.set(`${schedule.countryCode}:${schedule.scheduleId}:${schedule.releaseId}`, schedule);
    }
  }

  const rawFlags: AuditFlag[] = [];
  const flagIdsByLine = new Map<string, string[]>();
  const addLineFlag = (lineId: string, flagId: string) => {
    const arr = flagIdsByLine.get(lineId) ?? [];
    if (!arr.includes(flagId)) arr.push(flagId);
    flagIdsByLine.set(lineId, arr);
  };

  // Track claimed discrepancy cents per line so total never double-counts the same cents
  const remainingBilledByLine = new Map<string, number>();
  for (const li of claim.lineItems) {
    remainingBilledByLine.set(li.id, Math.max(0, li.billedMinor));
  }

  const remainingReviewableByLine = new Map(remainingBilledByLine);
  const allocate = (lineIds: string[], requestedMinor: number, remainingByLine: Map<string, number>): number => {
    let remainingRequest = Math.max(0, Math.round(requestedMinor));
    let allocated = 0;
    for (const lid of lineIds) {
      if (remainingRequest <= 0) break;
      const available = remainingByLine.get(lid) ?? 0;
      const take = Math.min(available, remainingRequest);
      remainingByLine.set(lid, available - take);
      allocated += take;
      remainingRequest -= take;
    }
    return allocated;
  };
  const allocateDiscrepancy = (lineIds: string[], amount: number, estimatedPriceOnly = false): number => {
    if (!estimatedPriceOnly) allocate(lineIds, amount, remainingReviewableByLine);
    return allocate(lineIds, amount, remainingBilledByLine);
  };

  const isCompatibleUsClaim = claim.countryCode === "US" && claim.currency === "USD";
  const missingEvidencePrompts: string[] = [];

  // RULE 1: Duplicate / Phantom Charge — identical (cptCode, serviceDate) without modifier 59, 76, or 91
  {
    const groups = new Map<string, ClaimLineItem[]>();
    for (const li of claim.lineItems) {
      const key = duplicateChargeKey(li);
      if (!key) continue;
      const list = groups.get(key) ?? [];
      list.push(li);
      groups.set(key, list);
    }

    let dupCounter = 1;
    for (const [, group] of groups) {
      if (group.length < 2) continue;
      // First occurrence is primary; check each subsequent line for repeat modifier
      const unexemptDuplicates = group.slice(1).filter(
        (li) => !li.modifiers.some((m) => REPEAT_MODIFIERS.has(m.trim().toUpperCase())),
      );
      if (unexemptDuplicates.length === 0) continue;

      const cpt = group[0].cptCode.trim().toUpperCase();
      const service = cpt ? `CPT ${cpt}` : group[0].description;
      const dos = group[0].serviceDate;
      const duplicateTotalMinor = unexemptDuplicates.reduce((s, l) => s + l.billedMinor, 0);
      const affectedIds = unexemptDuplicates.map((l) => l.id);
      const dedupMinor = allocateDiscrepancy(affectedIds, duplicateTotalMinor);
      const flagId = `flag-dup-${dupCounter++}`;

      rawFlags.push({
        id: flagId,
        ruleId: "RULE_1_DUPLICATE_CHARGE",
        severity: "critical",
        title: `Duplicate Billing Detected — ${service}`,
        forensicSummary: `Potential duplicate charge: ${service} appears ${group.length} times on ${dos} without a distinct repeat-procedure modifier (59, 76, or 91), representing ${formatMoney(duplicateTotalMinor, claim.currency)} in duplicate charges.`,
        evidenceStatus: "confirmed_evidence",
        affectedLineIds: affectedIds,
        citedCodes: {
          cptCodes: cpt ? [cpt] : [],
        },
        discrepancyMinor: duplicateTotalMinor,
        deduplicatedDiscrepancyMinor: dedupMinor,
        currency: claim.currency,
      });

      for (const lid of affectedIds) addLineFlag(lid, flagId);
    }
  }

  // RULE 3: NCCI CPT Unbundling (run before price spike so unbundled component attribution avoids double-counting)
  if (isCompatibleUsClaim) {
    let ncciCounter = 1;
    const byDate = new Map<string, ClaimLineItem[]>();
    for (const li of claim.lineItems) {
      const arr = byDate.get(li.serviceDate) ?? [];
      arr.push(li);
      byDate.set(li.serviceDate, arr);
    }

    for (const [dos, linesOnDate] of byDate) {
      for (const pair of ncciPairs) {
        if (pair.effectiveDate && dos < pair.effectiveDate) continue;
        if (pair.deletionDate && dos > pair.deletionDate) continue;

        const col1Lines = linesOnDate.filter((l) => l.cptCode.trim().toUpperCase() === pair.column1);
        const col2Lines = linesOnDate.filter((l) => l.cptCode.trim().toUpperCase() === pair.column2);
        if (col1Lines.length === 0 || col2Lines.length === 0) continue;

        const unexemptCol2 = col2Lines.filter((l) => {
          if (pair.modifierIndicator === "0") return true;
          return !l.modifiers.some((m) => NCCI_OVERRIDE_MODIFIERS.has(m.trim().toUpperCase()));
        });
        if (unexemptCol2.length === 0) continue;

        const componentOverchargeMinor = unexemptCol2.reduce((s, l) => s + l.billedMinor, 0);
        const affectedIds = unexemptCol2.map((l) => l.id);
        const dedupMinor = allocateDiscrepancy(affectedIds, componentOverchargeMinor);
        const flagId = `flag-ncci-${ncciCounter++}`;

        rawFlags.push({
          id: flagId,
          ruleId: "RULE_3_NCCI_UNBUNDLING",
          severity: "high",
          title: `NCCI CPT Unbundling — ${pair.column1} + ${pair.column2}`,
          forensicSummary: `Potential unbundled CPT pair on ${dos}: component code ${pair.column2} (${pair.column2Description}) was billed separately alongside comprehensive code ${pair.column1} (${pair.column1Description}). ${pair.rationale}`,
          evidenceStatus: "confirmed_evidence",
          affectedLineIds: [col1Lines[0].id, ...affectedIds],
          citedCodes: {
            cptCodes: [pair.column1, pair.column2],
            ncciPair: { column1: pair.column1, column2: pair.column2 },
          },
          discrepancyMinor: componentOverchargeMinor,
          deduplicatedDiscrepancyMinor: dedupMinor,
          currency: claim.currency,
        });

        addLineFlag(col1Lines[0].id, flagId);
        for (const lid of affectedIds) addLineFlag(lid, flagId);
      }
    }
  }

  // RULE 2: Country-matched Benchmark Price Spike
  let spikeCounter = 1;
  const thresholdBps = Math.round(multiplierThreshold * 100);
  const priceSpikeLineScores: number[] = [];

  for (const li of claim.lineItems) {
    const match = lineMatches.get(li.id);
    if (!match?.matched || !match.totalBenchmarkMinor || match.totalBenchmarkMinor <= 0) {
      continue;
    }
    if (match.currency !== claim.currency) continue;

    const referenceMinor =
      match.amountMeaning === "fee_range" && typeof match.rangeMaxMinor === "number" && match.rangeMaxMinor > 0
        ? match.rangeMaxMinor
        : match.totalBenchmarkMinor;

    if (li.billedMinor * 100 > referenceMinor * thresholdBps) {
      const diffMinor = li.billedMinor - referenceMinor;
      const ratio = li.billedMinor / referenceMinor;
      const dedupMinor = allocateDiscrepancy([li.id], diffMinor, true);
      const flagId = `flag-spike-${spikeCounter++}`;

      rawFlags.push({
        id: flagId,
        ruleId: "RULE_2_BENCHMARK_SPIKE",
        severity: ratio >= 5 ? "critical" : "high",
        title: `Benchmark Variance (${ratio.toFixed(1)}×) — ${li.cptCode}`,
        forensicSummary: `Billed charge ${formatMoney(li.billedMinor, claim.currency)} is ${ratio.toFixed(1)}× above the ${match.countryCode} ${match.scheduleName} (${match.releaseId}) benchmark of ${formatMoney(referenceMinor, claim.currency)} (difference: ${formatMoney(diffMinor, claim.currency)}).`,
        evidenceStatus: "confirmed_evidence",
        affectedLineIds: [li.id],
        citedCodes: {
          cptCodes: [li.cptCode],
          modifiers: li.modifiers.length ? li.modifiers : undefined,
        },
        benchmarkCitation: {
          countryCode: match.countryCode!,
          scheduleId: match.scheduleId!,
          releaseId: match.releaseId!,
          effectivePeriod: match.effectivePeriod!,
          sourceUrl: match.sourceUrl!,
        },
        discrepancyMinor: diffMinor,
        deduplicatedDiscrepancyMinor: dedupMinor,
        currency: claim.currency,
      });

      addLineFlag(li.id, flagId);
      priceSpikeLineScores.push(10 + Math.min(25, Math.floor((ratio - multiplierThreshold) * 4)));
    }
  }

  // RULE 4: ER / E&M Upcoding (99284 / 99285 paired exclusively with low-acuity ICD-10)
  if (isCompatibleUsClaim) {
    let erCounter = 1;
    for (const li of claim.lineItems) {
      const code = li.cptCode.trim().toUpperCase();
      if (code !== "99284" && code !== "99285") continue;

      const dxList = Array.from(
        new Set([...(li.diagnosisCodes ?? []), ...(claim.diagnosisCodes ?? [])].map((d) => d.trim().toUpperCase()).filter(Boolean)),
      );

      if (dxList.length === 0) {
        const prompt = `ER E&M code ${code} lacks ICD-10 diagnosis codes; add encounter diagnoses before evaluating acuity level.`;
        missingEvidencePrompts.push(prompt);
        const flagId = `flag-er-missing-${erCounter++}`;
        rawFlags.push({
          id: flagId,
          ruleId: "RULE_4_ER_ACUITY_MISMATCH",
          severity: "info",
          title: `Missing Diagnosis Evidence — ER ${code}`,
          forensicSummary: prompt,
          evidenceStatus: "missing_evidence",
          missingEvidenceNote: prompt,
          affectedLineIds: [li.id],
          citedCodes: { cptCodes: [code] },
          discrepancyMinor: 0,
          deduplicatedDiscrepancyMinor: 0,
          currency: claim.currency,
        });
        addLineFlag(li.id, flagId);
        continue;
      }

      if (dxList.every(isLowAcuityIcd10)) {
        // Estimate variance vs Level 2 ER visit (99282) if benchmarked in active US MPFS
        let level2BenchmarkMinor = 0;
        const usSched = schedules.find((s) => s.countryCode === "US" && s.scheduleId === "US_CMS_MPFS");
        const level2Rate = usSched?.rates.find((r) => r.code === "99282");
        const lineMatch = lineMatches.get(li.id);
        if (level2Rate && lineMatch?.totalBenchmarkMinor) {
          level2BenchmarkMinor = level2Rate.facilityRateMinor ?? level2Rate.unitRateMinor;
        }
        const estimatedDiffMinor =
          lineMatch?.totalBenchmarkMinor && level2BenchmarkMinor > 0 && lineMatch.totalBenchmarkMinor > level2BenchmarkMinor
            ? lineMatch.totalBenchmarkMinor - level2BenchmarkMinor
            : Math.round(li.billedMinor * 0.5);

        const dedupMinor = allocateDiscrepancy([li.id], estimatedDiffMinor, true);
        const flagId = `flag-er-${erCounter++}`;

        rawFlags.push({
          id: flagId,
          ruleId: "RULE_4_ER_ACUITY_MISMATCH",
          severity: "high",
          title: `Potential ER Acuity Mismatch — ${code}`,
          forensicSummary: `Potential level-of-care discrepancy: high-severity ER E&M code ${code} is paired exclusively with low-acuity ICD-10 diagnosis code(s) (${dxList.join(", ")}). Request clinical MDM documentation justifying ${code} over lower-acuity E&M levels.`,
          evidenceStatus: "confirmed_evidence",
          affectedLineIds: [li.id],
          citedCodes: {
            cptCodes: [code],
            icd10Codes: dxList,
          },
          discrepancyMinor: estimatedDiffMinor,
          deduplicatedDiscrepancyMinor: dedupMinor,
          currency: claim.currency,
        });
        addLineFlag(li.id, flagId);
      }
    }
  }

  // RULE 5: Contradictory / Wrongful Denial (CARC vs ICD-10 + policy clause)
  if (isCompatibleUsClaim) {
    const activeClauses: PolicyClause[] = seededPolicies.filter((p) =>
      claim.policyClauseIds.includes(p.id) || claim.customPolicyClauseText?.trim() === p.clauseText,
    );
    let denialCounter = 1;
    for (const li of claim.lineItems) {
      if (!li.carcCodes || li.carcCodes.length === 0) continue;

      const denialCarcs = li.carcCodes
        .map((c) => c.trim().toUpperCase())
        .filter((c) => c === "CO-50" || c === "CO-197" || c === "CO-204" || c === "CO-97" || c === "CO-16" || c === "PR-1");

      if (denialCarcs.length === 0) continue;

      const dxList = Array.from(
        new Set([...(li.diagnosisCodes ?? []), ...(claim.diagnosisCodes ?? [])].map((d) => d.trim().toUpperCase()).filter(Boolean)),
      );

      if (dxList.length === 0 || activeClauses.length === 0) {
        const missingParts = [
          dxList.length === 0 ? "ICD-10 diagnosis codes" : "",
          activeClauses.length === 0 ? "policy coverage clause selection" : "",
        ].filter(Boolean);
        const prompt = `Remittance code ${denialCarcs.join(", ")} on CPT ${li.cptCode} requires ${missingParts.join(" and ")} before evaluating policy contradiction.`;
        missingEvidencePrompts.push(prompt);
        const flagId = `flag-denial-missing-${denialCounter++}`;
        rawFlags.push({
          id: flagId,
          ruleId: "RULE_5_WRONGFUL_DENIAL",
          severity: "info",
          title: `Incomplete Denial Context — ${denialCarcs.join(", ")}`,
          forensicSummary: prompt,
          evidenceStatus: "missing_evidence",
          missingEvidenceNote: prompt,
          affectedLineIds: [li.id],
          citedCodes: {
            cptCodes: [li.cptCode],
            carcCodes: denialCarcs,
            icd10Codes: dxList.length ? dxList : undefined,
          },
          discrepancyMinor: 0,
          deduplicatedDiscrepancyMinor: 0,
          currency: claim.currency,
        });
        addLineFlag(li.id, flagId);
        continue;
      }

      for (const carc of denialCarcs) {
        const matchingClause = activeClauses.find((clause) => {
          if (!clause.challengedCarcCodes.includes(carc)) return false;
          return dxList.some((dx) =>
            clause.supportedDiagnosisPrefixes.some((prefix) => dx.startsWith(prefix)),
          );
        });

        if (!matchingClause) continue;

        const carcMeta = carcLookup.get(carc);
        const disputedMinor = Math.max(
          0,
          li.patientRespMinor ?? li.billedMinor - (li.paidMinor ?? 0),
        );
        const dedupMinor = allocateDiscrepancy([li.id], disputedMinor);
        const flagId = `flag-denial-${denialCounter++}`;

        rawFlags.push({
          id: flagId,
          ruleId: "RULE_5_WRONGFUL_DENIAL",
          severity: "critical",
          title: `Potential Contradictory Denial — ${carc} on ${li.cptCode}`,
          forensicSummary: `Potential coverage discrepancy under "${matchingClause.title}" (${matchingClause.id}): Payer applied ${carc} (${carcMeta?.officialDescription ?? "Denial/Adjustment"}), which appears inconsistent with submitted ICD-10 diagnosis ${dxList.join(", ")} and the selected coverage terms.`,
          evidenceStatus: "confirmed_evidence",
          affectedLineIds: [li.id],
          citedCodes: {
            cptCodes: [li.cptCode],
            icd10Codes: dxList,
            carcCodes: [carc],
            rarcCodes: li.rarcCodes.length ? li.rarcCodes : undefined,
            policyClauseId: matchingClause.id,
          },
          discrepancyMinor: disputedMinor,
          deduplicatedDiscrepancyMinor: dedupMinor,
          currency: claim.currency,
        });
        addLineFlag(li.id, flagId);
      }
    }
  }

  // Build line comparisons & totals
  let applicableBenchmarkTotalMinor = 0;
  let benchmarkedLineCount = 0;
  let unbenchmarkedLineCount = 0;

  const lineComparisons: LineAuditComparison[] = claim.lineItems.map((li) => {
    const match = lineMatches.get(li.id) ?? {
      matched: false,
      countryCode: claim.countryCode,
      currency: claim.currency,
    };
    const flagIds = flagIdsByLine.get(li.id) ?? [];

    let ratioToBenchmark: number | null = null;
    let isPriceSpike = false;

    if (match.matched && match.totalBenchmarkMinor && match.totalBenchmarkMinor > 0) {
      benchmarkedLineCount += 1;
      const refMinor =
        match.amountMeaning === "fee_range" && typeof match.rangeMaxMinor === "number" && match.rangeMaxMinor > 0
          ? match.rangeMaxMinor
          : match.totalBenchmarkMinor;
      applicableBenchmarkTotalMinor += refMinor;
      ratioToBenchmark = li.billedMinor / refMinor;
      isPriceSpike = li.billedMinor * 100 > refMinor * thresholdBps;
    } else {
      unbenchmarkedLineCount += 1;
    }

    const lineAttributedDiscrepancy =
      li.billedMinor - (remainingBilledByLine.get(li.id) ?? li.billedMinor);

    return {
      lineId: li.id,
      lineNumber: li.lineNumber,
      cptCode: li.cptCode,
      description: li.description,
      units: li.units,
      billedMinor: li.billedMinor,
      benchmark: match,
      ratioToBenchmark,
      isPriceSpike,
      potentialDiscrepancyMinor: lineAttributedDiscrepancy,
      reviewableDiscrepancyMinor: Math.max(0, li.billedMinor) - (remainingReviewableByLine.get(li.id) ?? 0),
      flagIds,
    };
  });

  const potentialDiscrepancyMinor = rawFlags.reduce(
    (sum, f) => sum + f.deduplicatedDiscrepancyMinor,
    0,
  );

  // Monotonic Risk Score (P4): never decreases if any line's billed-to-benchmark ratio increases
  const confirmedDupCount = rawFlags.filter(
    (f) => f.ruleId === "RULE_1_DUPLICATE_CHARGE" && f.evidenceStatus === "confirmed_evidence",
  ).length;
  const confirmedNcciCount = rawFlags.filter(
    (f) => f.ruleId === "RULE_3_NCCI_UNBUNDLING" && f.evidenceStatus === "confirmed_evidence",
  ).length;
  const confirmedErCount = rawFlags.filter(
    (f) => f.ruleId === "RULE_4_ER_ACUITY_MISMATCH" && f.evidenceStatus === "confirmed_evidence",
  ).length;
  const confirmedDenialCount = rawFlags.filter(
    (f) => f.ruleId === "RULE_5_WRONGFUL_DENIAL" && f.evidenceStatus === "confirmed_evidence",
  ).length;

  const ruleBaseScore =
    Math.min(30, confirmedDupCount * 18) +
    Math.min(25, confirmedNcciCount * 15) +
    Math.min(20, confirmedErCount * 14) +
    Math.min(20, confirmedDenialCount * 14);

  const spikeSeverityScore = Math.min(
    45,
    priceSpikeLineScores.reduce((a, b) => a + b, 0),
  );

  const riskScore = Math.min(100, Math.round(ruleBaseScore + spikeSeverityScore));

  const scheduleProvenance = Array.from(usedSchedules.values()).map((s) => ({
    countryCode: s.countryCode,
    scheduleId: s.scheduleId,
    scheduleName: s.scheduleName,
    releaseId: s.releaseId,
    effectivePeriod: s.effectivePeriod,
    sourceUrl: s.sourceUrl,
    lastVerifiedAt: s.lastRefreshedIso,
    isBundledSnapshot: !s.lastRefreshedIso,
  }));

  const totalBilledMinor = claim.lineItems.reduce((sum, li) => sum + li.billedMinor, 0);

  return {
    claimId: claim.id,
    generatedAtIso,
    countryCode: claim.countryCode,
    countryResolution: claim.countryResolution,
    currency: claim.currency,
    multiplierThreshold,
    totalBilledMinor,
    applicableBenchmarkTotalMinor,
    benchmarkedLineCount,
    unbenchmarkedLineCount,
    potentialDiscrepancyMinor,
    riskScore,
    lineComparisons,
    flags: rawFlags,
    scheduleProvenance,
    missingEvidencePrompts,
    disclaimer: AUDIT_DISCLAIMER,
  };
}
