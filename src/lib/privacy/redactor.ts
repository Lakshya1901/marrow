import { z } from "zod";
import type {
  ClaimDocument,
  RedactedClaimSummary,
  RedactedLineItem,
  RedactionDiff,
  RedactionDiffEntry,
} from "@/types/marrow";

const REGEX_RULES: Array<{
  category: RedactionDiffEntry["category"];
  token: string;
  pattern: RegExp;
}> = [
  {
    category: "ssn",
    token: "[REDACTED_SSN]",
    pattern: /\b(?:SSN[:\s#-]*)?\d{3}[-\s]?\d{2}[-\s]?\d{4}\b/gi,
  },
  {
    category: "email",
    token: "[REDACTED_EMAIL]",
    pattern: /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g,
  },
  {
    category: "phone",
    token: "[REDACTED_PHONE]",
    pattern: /(?:\+?1[-.\s]?)?\(?\d{3}\)?[-.\s]\d{3}[-.\s]\d{4}\b/g,
  },
  {
    category: "dob",
    token: "[REDACTED_DOB]",
    pattern: /\b(?:DOB|Date of Birth|Birthdate)[:\s#-]*\d{1,4}[-/]\d{1,2}[-/]\d{1,4}\b/gi,
  },
  {
    category: "member_id",
    token: "[REDACTED_MEMBER_ID]",
    pattern: /\b(?:Member\s*(?:ID|No|#)|Subscriber\s*(?:ID|#))[:\s#-]*[A-Z0-9-]{4,24}\b/gi,
  },
  {
    category: "policy_id",
    token: "[REDACTED_POLICY_ID]",
    pattern: /\b(?:Policy\s*(?:ID|No|#)|Group\s*(?:ID|No|#))[:\s#-]*[A-Z0-9-]{4,24}\b/gi,
  },
  {
    category: "account_id",
    token: "[REDACTED_ACCOUNT_ID]",
    pattern: /\b(?:Account\s*(?:ID|No|#)|Patient\s*(?:ID|Acct)|MRN)[:\s#-]*[A-Z0-9-]{4,24}\b/gi,
  },
  {
    category: "patient_name",
    token: "[REDACTED_PATIENT]",
    pattern: /\b(?:Patient[ \t]*Name|Patient|Subscriber[ \t]*Name)[: \t]+([A-Z][a-zA-Z'’-]+(?:[ \t]+[A-Z][a-zA-Z'’-]+){1,3})/g,
  },
  {
    category: "address",
    token: "[REDACTED_ADDRESS]",
    pattern: /\b\d{1,5}[ \t]+[A-Za-z0-9. \t]{2,35}[ \t]+(?:Street|St|Avenue|Ave|Road|Rd|Boulevard|Blvd|Drive|Dr|Lane|Ln|Court|Ct|Way|Place|Pl)\b(?:,[ \t]*[A-Za-z \t]+(?:,[ \t]*[A-Z]{2}[ \t]*\d{5}(?:-\d{4})?)?)?/gi,
  },
];

function previewValue(raw: string): string {
  const trimmed = raw.trim();
  if (trimmed.length <= 4) return "***";
  return `${trimmed.slice(0, 2)}***${trimmed.slice(-2)} (${trimmed.length} chars)`;
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function buildServiceDayLookup(dates: string[]): Map<string, string> {
  const unique = Array.from(new Set(dates.filter(Boolean))).sort();
  const map = new Map<string, string>();
  unique.forEach((d, idx) => {
    map.set(d, `Day ${idx + 1}`);
  });
  return map;
}

export function scrubTextPii(
  inputText: string,
  knownValues: Array<{ category: RedactionDiffEntry["category"]; fieldPath: string; value?: string; token: string }> = [],
): { redactedText: string; entries: RedactionDiffEntry[] } {
  let text = inputText;
  const entries: RedactionDiffEntry[] = [];
  let counter = 1;

  for (const item of knownValues) {
    if (!item.value || item.value.trim().length < 2) continue;
    const escaped = escapeRegExp(item.value.trim());
    const re = new RegExp(escaped, "gi");
    if (re.test(text)) {
      text = text.replace(re, item.token);
      entries.push({
        id: `redaction-${counter++}`,
        category: item.category,
        fieldPath: item.fieldPath,
        beforePreview: previewValue(item.value),
        afterToken: item.token,
      });
    } else {
      // Record structured field stripping even if not repeated in prose
      entries.push({
        id: `redaction-${counter++}`,
        category: item.category,
        fieldPath: item.fieldPath,
        beforePreview: previewValue(item.value),
        afterToken: item.token,
      });
    }
  }

  for (const rule of REGEX_RULES) {
    text = text.replace(rule.pattern, (match) => {
      // Never redact medical code prefixes like CPT 99285 or ICD-10 R07.9 or dollar amounts
      if (/^\$?\d+(?:\.\d{2})?$/.test(match.trim())) {
        return match;
      }
      entries.push({
        id: `redaction-${counter++}`,
        category: rule.category,
        fieldPath: "rawText",
        beforePreview: previewValue(match),
        afterToken: rule.token,
      });
      return rule.token;
    });
  }

  return { redactedText: text, entries };
}

export function redactClaimDocument(claim: ClaimDocument): RedactionDiff {
  const p = claim.patient ?? {};
  const knownValues: Array<{
    category: RedactionDiffEntry["category"];
    fieldPath: string;
    value?: string;
    token: string;
  }> = [
    { category: "patient_name", fieldPath: "patient.fullName", value: p.fullName, token: "[REDACTED_PATIENT]" },
    { category: "dob", fieldPath: "patient.dateOfBirth", value: p.dateOfBirth, token: "[REDACTED_DOB]" },
    { category: "ssn", fieldPath: "patient.ssn", value: p.ssn, token: "[REDACTED_SSN]" },
    { category: "phone", fieldPath: "patient.phone", value: p.phone, token: "[REDACTED_PHONE]" },
    { category: "email", fieldPath: "patient.email", value: p.email, token: "[REDACTED_EMAIL]" },
    { category: "address", fieldPath: "patient.streetAddress", value: p.streetAddress, token: "[REDACTED_ADDRESS]" },
    { category: "member_id", fieldPath: "patient.memberId", value: p.memberId, token: "[REDACTED_MEMBER_ID]" },
    { category: "policy_id", fieldPath: "patient.policyId", value: p.policyId, token: "[REDACTED_POLICY_ID]" },
    { category: "account_id", fieldPath: "patient.accountNumber", value: p.accountNumber, token: "[REDACTED_ACCOUNT_ID]" },
  ];

  const sourceText =
    claim.rawUnredactedText ??
    [
      p.fullName ? `Patient: ${p.fullName}` : "",
      p.dateOfBirth ? `DOB: ${p.dateOfBirth}` : "",
      p.ssn ? `SSN: ${p.ssn}` : "",
      p.phone ? `Phone: ${p.phone}` : "",
      p.email ? `Email: ${p.email}` : "",
      p.streetAddress ? `Address: ${p.streetAddress}` : "",
      p.memberId ? `Member ID: ${p.memberId}` : "",
      p.policyId ? `Policy ID: ${p.policyId}` : "",
      p.accountNumber ? `Account: ${p.accountNumber}` : "",
      ...claim.lineItems.map(
        (li) =>
          `Line ${li.lineNumber}: CPT ${li.cptCode} ${li.modifiers.join(",")} ${li.description} ($${(li.billedMinor / 100).toFixed(2)}) Dx:${li.diagnosisCodes.join(",")} CARC:${li.carcCodes.join(",")}`,
      ),
    ]
      .filter(Boolean)
      .join("\n");

  const { redactedText, entries } = scrubTextPii(sourceText, knownValues);
  const serviceDayMap = buildServiceDayLookup(claim.lineItems.map((li) => li.serviceDate));

  const redactedLines: RedactedLineItem[] = claim.lineItems.map((li) => ({
    id: li.id,
    lineNumber: li.lineNumber,
    cptCode: li.cptCode,
    description: li.description,
    modifiers: [...li.modifiers],
    units: li.units,
    billedMinor: li.billedMinor,
    currency: claim.currency,
    serviceDayLabel: serviceDayMap.get(li.serviceDate) ?? "Day 1",
    setting: li.setting,
    diagnosisCodes: [...li.diagnosisCodes],
    carcCodes: [...li.carcCodes],
    rarcCodes: [...li.rarcCodes],
  }));

  const redactedSummary: RedactedClaimSummary = {
    claimId: claim.id,
    currency: claim.currency,
    countryCode: claim.countryCode,
    totalBilledMinor: claim.totalBilledMinor,
    diagnosisCodes: [...claim.diagnosisCodes],
    lineItems: redactedLines,
  };

  const cptSet = new Set<string>();
  const modSet = new Set<string>();
  const icdSet = new Set<string>(claim.diagnosisCodes);
  const carcRarcSet = new Set<string>();
  const amounts: number[] = [];

  for (const li of claim.lineItems) {
    cptSet.add(li.cptCode);
    li.modifiers.forEach((m) => modSet.add(m));
    li.diagnosisCodes.forEach((d) => icdSet.add(d));
    li.carcCodes.forEach((c) => carcRarcSet.add(c));
    li.rarcCodes.forEach((r) => carcRarcSet.add(r));
    amounts.push(li.billedMinor);
  }

  return {
    claimId: claim.id,
    entries,
    preservedCodes: {
      cptAndHcpcs: Array.from(cptSet),
      modifiers: Array.from(modSet),
      icd10: Array.from(icdSet),
      carcRarc: Array.from(carcRarcSet),
      monetaryAmountsMinor: amounts,
    },
    redactedText,
    redactedSummary,
    isClean: !hasUnredactedIdentifier(redactedText),
  };
}

export function hasUnredactedIdentifier(text: string): boolean {
  const ssnCheck = /\b\d{3}[-\s]?\d{2}[-\s]?\d{4}\b/;
  const emailCheck = /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/;
  const phoneCheck = /(?:\+?1[-.\s]?)?\(?\d{3}\)?[-.\s]\d{3}[-.\s]\d{4}\b/;
  const idLabelCheck = /\b(?:Member\s*ID|Policy\s*ID|Account\s*(?:ID|No|#)|MRN|SSN|DOB)[:\s#-]+(?!\[REDACTED_)[A-Z0-9-]{3,}/i;
  return (
    ssnCheck.test(text) ||
    emailCheck.test(text) ||
    phoneCheck.test(text) ||
    idLabelCheck.test(text)
  );
}

const ALLOWED_SUMMARY_KEYS = new Set([
  "claimId",
  "currency",
  "countryCode",
  "totalBilledMinor",
  "diagnosisCodes",
  "lineItems",
]);

const ALLOWED_LINE_KEYS = new Set([
  "id",
  "lineNumber",
  "cptCode",
  "description",
  "modifiers",
  "units",
  "billedMinor",
  "currency",
  "serviceDayLabel",
  "setting",
  "diagnosisCodes",
  "carcCodes",
  "rarcCodes",
]);

export function validatePreCloudRouteBPayload(summary: RedactedClaimSummary): {
  valid: boolean;
  errors: string[];
} {
  const errors: string[] = [];
  for (const key of Object.keys(summary)) {
    if (!ALLOWED_SUMMARY_KEYS.has(key)) {
      errors.push(`Unknown summary field blocked before cloud dispatch: ${key}`);
    }
  }
  for (const li of summary.lineItems) {
    for (const key of Object.keys(li)) {
      if (!ALLOWED_LINE_KEYS.has(key)) {
        errors.push(`Unknown line field blocked before cloud dispatch: ${key}`);
      }
    }
    if (hasRestrictedCloudText(li.description)) {
      errors.push(`Unresolved identifier detected in line ${li.lineNumber} description`);
    }
  }
  return { valid: errors.length === 0, errors };
}

function hasRestrictedCloudText(text: string): boolean {
  return hasUnredactedIdentifier(text) ||
    REGEX_RULES.some(({ pattern }) => new RegExp(pattern.source, pattern.flags.replace("g", "")).test(text)) ||
    /\b(?:\d{4}-\d{2}-\d{2}|\d{1,2}\/\d{1,2}\/\d{2,4})\b|\b(?:patient\s+owes|guarantor|statement\s+date|date\s+of\s+birth|amount\s+due|patient\s+name|claim\s+(?:number|id))\b/i.test(text);
}

const code = z.string().regex(/^(?=.*\d)[A-Z0-9][A-Z0-9.-]{0,6}$/);
const lineNumber = z.number().int().positive().safe();
const minorAmount = z.number().int().safe().nullable();
const outboundSchema = z.object({
  country: z.string().regex(/^[A-Z]{2}$/).nullable(),
  currency: z.string().regex(/^[A-Z]{3}$/).nullable(),
  lines: z.array(z.object({
    number: lineNumber,
    codes: z.array(code),
    diagnoses: z.array(code),
    adjustments: z.array(code),
    billedMinor: minorAmount,
    units: z.number().finite().positive().nullable(),
  }).strict()),
  findings: z.array(z.object({
    rule: z.enum(["RULE_1_DUPLICATE_CHARGE", "RULE_2_BENCHMARK_SPIKE", "RULE_3_NCCI_UNBUNDLING", "RULE_4_ER_ACUITY_MISMATCH", "RULE_5_WRONGFUL_DENIAL"]),
    lines: z.array(lineNumber),
    hasEvidence: z.boolean(),
    differenceMinor: minorAmount,
  }).strict()),
  policyClauses: z.array(z.string().trim().min(1).max(4000)).optional(),
}).strict();

export function validateSerializedOutboundPayload(serializedJson: string): { valid: boolean; errors: string[] } {
  try {
    const result = outboundSchema.safeParse(JSON.parse(serializedJson));
    if (!result.success) return { valid: false, errors: ["Unexpected field or value in online summary."] };
    // Scan decoded strings so JSON escaping cannot conceal restricted text. Numeric amounts are typed above.
    const strings: string[] = [];
    const collect = (value: unknown) => {
      if (typeof value === "string") strings.push(value);
      else if (value && typeof value === "object") Object.values(value).forEach(collect);
    };
    collect(result.data);
    if (strings.some(hasRestrictedCloudText)) return { valid: false, errors: ["Online summary contains restricted text."] };
    return { valid: true, errors: [] };
  } catch {
    return { valid: false, errors: ["Invalid online summary JSON."] };
  }
}

export function validatePolicyClauseForCloud(clauseText: string, knownIdentifiers: string[] = []): {
  valid: boolean;
  reason?: string;
} {
  const normalized = clauseText.trim().toLowerCase();
  const hasKnownIdentifier = knownIdentifiers.some((identifier) => {
    const value = identifier.trim().toLowerCase();
    return value.length > 2 && normalized.includes(value);
  });
  if (!normalized || normalized.length > 4000 || hasKnownIdentifier || hasRestrictedCloudText(clauseText)) {
    return { valid: false, reason: "Use up to 4,000 characters of coverage terms without personal information, dates, or bill text." };
  }
  return { valid: true };
}
