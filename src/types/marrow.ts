export type CurrencyCode = "USD" | "AUD" | "EUR" | "CAD" | "INR" | "NZD" | "SGD" | "GBP" | string;

export type CountryResolutionMode =
  | "detected"
  | "manual"
  | "ambiguous"
  | "unselected";

export type CareSetting = "facility" | "non_facility" | "laboratory" | "unknown";

type ClaimFormat = "sample" | "json" | "txt" | "pdf" | "image" | "edi_835" | "edi_837";

type RuleId =
  | "RULE_1_DUPLICATE_CHARGE"
  | "RULE_2_BENCHMARK_SPIKE"
  | "RULE_3_NCCI_UNBUNDLING"
  | "RULE_4_ER_ACUITY_MISMATCH"
  | "RULE_5_WRONGFUL_DENIAL";

type SeverityLevel = "critical" | "high" | "medium" | "low" | "info";

export type InferenceRouteSource = "on_device" | "in_cloud" | "deterministic" | "unknown";

export type PricingStatus = "active" | "requires_scheme" | "bill_review_only" | "unavailable";

export interface FacilityLocation {
  name?: string;
  street?: string;
  city?: string;
  regionOrState?: string;
  postalCode?: string;
  countryCode?: string;
  explicitServiceCountry?: string;
}

export interface ClaimLineItem {
  id: string;
  lineNumber: number;
  cptCode: string;
  description: string;
  modifiers: string[];
  units: number;
  billedMinor: number;
  allowedMinor?: number;
  paidMinor?: number;
  patientRespMinor?: number;
  serviceDate: string; // YYYY-MM-DD
  setting: CareSetting;
  diagnosisCodes: string[];
  carcCodes: string[];
  rarcCodes: string[];
  placeOfService?: string;
  schemeContext?: Record<string, string>;
}

export interface X12LoopMeta {
  transactionSetId: "835" | "837";
  elementSeparator: string;
  componentSeparator: string;
  segmentTerminator: string;
  isaControlNumber: string;
  gsControlNumber: string;
  stControlNumber: string;
  rawEnvelope?: {
    isaSegment: string;
    gsSegment: string;
    stSegment: string;
    seSegment: string;
    geSegment: string;
    ieaSegment: string;
  };
  canonicalSegments: string[];
}

export interface ClaimDocument {
  extractionMethod?: "local_ocr";
  id: string;
  title: string;
  format: ClaimFormat;
  currency: CurrencyCode;
  totalBilledMinor: number;
  patientResponsibilityMinor?: number;
  insurancePaidMinor?: number;
  serviceDateStart: string;
  serviceDateEnd: string;
  facility: FacilityLocation;
  countryCode: string | null;
  countryResolution: CountryResolutionMode;
  countryEvidence: string;
  requiresSchemeDetail?: {
    countryCode: string;
    prompt: string;
    field: "regionOrState" | "cityTier" | "wardEntitlement" | "tariffTier" | "schemeEligibility";
    options: string[];
    selectedValue?: string;
  };
  patient?: {
    fullName?: string;
    dateOfBirth?: string;
    ssn?: string;
    phone?: string;
    email?: string;
    streetAddress?: string;
    memberId?: string;
    policyId?: string;
    accountNumber?: string;
  };
  payer?: {
    name?: string;
    mailingAddress?: string;
    claimNumber?: string;
  };
  diagnosisCodes: string[];
  policyClauseIds: string[];
  customPolicyClauseText?: string;
  lineItems: ClaimLineItem[];
  rawUnredactedText?: string;
  x12Meta?: X12LoopMeta;
  extractionIncomplete?: {
    isIncomplete: boolean;
    reason: string;
    omittedPagesOrLines: number;
  };
}

export interface RedactionDiffEntry {
  id: string;
  category:
    | "patient_name"
    | "dob"
    | "ssn"
    | "phone"
    | "email"
    | "address"
    | "member_id"
    | "policy_id"
    | "account_id";
  fieldPath: string;
  beforePreview: string;
  afterToken: string;
}

export interface RedactedLineItem {
  id: string;
  lineNumber: number;
  cptCode: string;
  description: string;
  modifiers: string[];
  units: number;
  billedMinor: number;
  currency: CurrencyCode;
  serviceDayLabel: string; // e.g., "Day 1", "Day 2" (dates compared locally)
  setting: CareSetting;
  diagnosisCodes: string[];
  carcCodes: string[];
  rarcCodes: string[];
}

export interface RedactedClaimSummary {
  claimId: string;
  currency: CurrencyCode;
  countryCode: string | null;
  totalBilledMinor: number;
  diagnosisCodes: string[];
  lineItems: RedactedLineItem[];
}

export interface RedactionDiff {
  claimId: string;
  entries: RedactionDiffEntry[];
  preservedCodes: {
    cptAndHcpcs: string[];
    modifiers: string[];
    icd10: string[];
    carcRarc: string[];
    monetaryAmountsMinor: number[];
  };
  redactedText: string;
  redactedSummary: RedactedClaimSummary;
  isClean: boolean;
}

export interface BenchmarkMatch {
  matched: boolean;
  countryCode: string | null;
  currency: CurrencyCode;
  scheduleId?: string;
  scheduleName?: string;
  releaseId?: string;
  effectivePeriod?: string;
  sourceUrl?: string;
  locality?: string;
  setting?: string;
  unitRateMinor?: number;
  rangeMinMinor?: number;
  rangeMaxMinor?: number;
  totalBenchmarkMinor?: number;
  amountMeaning?: "allowed_fee" | "payer_contribution" | "fee_range" | "package_rate" | "tariff";
  reasonIfUnbenchmarked?: string;
}

export interface LineAuditComparison {
  lineId: string;
  lineNumber: number;
  cptCode: string;
  description: string;
  units: number;
  billedMinor: number;
  benchmark: BenchmarkMatch;
  ratioToBenchmark: number | null;
  isPriceSpike: boolean;
  potentialDiscrepancyMinor: number;
  reviewableDiscrepancyMinor: number;
  flagIds: string[];
}

export interface AuditFlag {
  id: string;
  ruleId: RuleId;
  severity: SeverityLevel;
  title: string;
  forensicSummary: string;
  evidenceStatus: "confirmed_evidence" | "missing_evidence";
  missingEvidenceNote?: string;
  affectedLineIds: string[];
  citedCodes: {
    cptCodes: string[];
    modifiers?: string[];
    icd10Codes?: string[];
    carcCodes?: string[];
    rarcCodes?: string[];
    policyClauseId?: string;
    ncciPair?: { column1: string; column2: string };
  };
  benchmarkCitation?: {
    countryCode: string;
    scheduleId: string;
    releaseId: string;
    effectivePeriod: string;
    sourceUrl: string;
  };
  discrepancyMinor: number;
  deduplicatedDiscrepancyMinor: number;
  currency: CurrencyCode;
}

export interface AuditReport {
  claimId: string;
  generatedAtIso: string;
  countryCode: string | null;
  countryResolution: CountryResolutionMode;
  currency: CurrencyCode;
  multiplierThreshold: number;
  totalBilledMinor: number;
  applicableBenchmarkTotalMinor: number;
  benchmarkedLineCount: number;
  unbenchmarkedLineCount: number;
  potentialDiscrepancyMinor: number;
  riskScore: number; // 0-100 monotonic
  lineComparisons: LineAuditComparison[];
  flags: AuditFlag[];
  scheduleProvenance: {
    countryCode: string | null;
    scheduleId: string;
    scheduleName: string;
    releaseId: string;
    effectivePeriod: string;
    sourceUrl: string;
    lastVerifiedAt?: string;
    isBundledSnapshot: boolean;
  }[];
  missingEvidencePrompts: string[];
  disclaimer: string;
}

export interface PricingRateEntry {
  code: string;
  codingSystem: "CPT" | "HCPCS" | "MBS" | "CCAM" | "OHIP" | "INAMI" | "CGHS" | "ACC" | "MOH" | "NHS";
  description: string;
  scheduleId: string;
  countryCode: string;
  currency: CurrencyCode;
  unitRateMinor: number;
  rangeMinMinor?: number;
  rangeMaxMinor?: number;
  facilityRateMinor?: number;
  nonFacilityRateMinor?: number;
  locality: string;
  setting: CareSetting;
  effectiveStart: string;
  effectiveEnd: string;
  releaseId: string;
  sourceUrl: string;
  amountMeaning: "allowed_fee" | "payer_contribution" | "fee_range" | "package_rate" | "tariff";
}

export interface PricingScheduleSnapshot {
  countryCode: string;
  countryName: string;
  scheduleId: string;
  scheduleName: string;
  codingSystems: string[];
  currency: CurrencyCode;
  releaseId: string;
  effectivePeriod: string;
  sourceUrl: string;
  verifiedFromOfficialRelease: boolean;
  verificationNote: string;
  lastRefreshedIso?: string;
  requiresSchemeDetail?: {
    prompt: string;
    field: "regionOrState" | "cityTier" | "wardEntitlement" | "tariffTier" | "schemeEligibility";
    options: string[];
  };
  rates: PricingRateEntry[];
}

export interface NcciPairEntry {
  column1: string;
  column2: string;
  column1Description: string;
  column2Description: string;
  effectiveDate: string;
  deletionDate: string | null;
  modifierIndicator: "0" | "1"; // 0 = never separate; 1 = override allowed with distinct-service modifier
  rationale: string;
  source: string;
}

export interface CarcRarcEntry {
  code: string;
  type: "CARC" | "RARC";
  groupCode?: "CO" | "PR" | "OA" | "PI";
  shortLabel: string;
  officialDescription: string;
  patientDefenseHint: string;
  source: string;
}

export interface PolicyClause {
  id: string;
  title: string;
  category: "emergency" | "imaging" | "preventive_lab" | "prior_auth" | "custom";
  clauseText: string;
  supportedDiagnosisPrefixes: string[];
  challengedCarcCodes: string[];
}

interface AiTriageItem {
  lineId: string;
  cptCode: string;
  plainEnglishExplanation: string;
  nextStepQuestion: string;
}

export interface AiTriageResult {
  summary: string;
  items: AiTriageItem[];
  inferenceSource: InferenceRouteSource;
  modelUsed: string;
}

export interface AiDraftResult {
  policyCrossCheckSummary: string;
  appealNarrative: string;
  disputeNarrative: string;
  regulatorNarrative: string;
  inferenceSource: InferenceRouteSource;
  modelUsed: string;
}

export interface CountryCatalogEntry {
  code: string; // ISO 3166-1 alpha-2
  name: string;
  aliases: string[];
  pricingScopeLabel: string;
  status: PricingStatus;
  currency?: CurrencyCode;
  requiresDetailPrompt?: string;
}
