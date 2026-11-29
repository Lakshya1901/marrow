import erUpcoding from "./er-upcoding.json";
import unbundledBloodwork from "./unbundled-bloodwork.json";
import duplicateMri from "./duplicate-mri.json";
import wrongfulMriDenial from "./wrongful-mri-denial.json";
import { parseJsonToClaimDocument } from "@/lib/parsers/text-json";
import type { ClaimDocument, ClaimLineItem } from "@/types/marrow";

export interface SampleCaseMeta {
  key: "er_upcoding" | "unbundled_bloodwork" | "duplicate_mri" | "wrongful_mri_denial";
  label: string;
  shortTag: string;
  description: string;
  buildClaim: () => ClaimDocument;
}

export const SYNTHETIC_SAMPLE_CASES: SampleCaseMeta[] = [
  {
    key: "er_upcoding",
    label: "ER Level-5 Upcoding",
    shortTag: "99285 · J06.9",
    description: "Level 5 ER E&M ($2,150.00 vs CMS $171.35) paired solely with acute URI J06.9.",
    buildClaim: () => ({
      ...parseJsonToClaimDocument(JSON.stringify(erUpcoding), erUpcoding.title),
      format: "sample",
    }),
  },
  {
    key: "unbundled_bloodwork",
    label: "Unbundled Metabolic Bloodwork",
    shortTag: "80053 + 82310 + 84132",
    description: "CMP (80053) billed alongside included analytes (82310, 84132) and CBC overlap (85025/85027).",
    buildClaim: () => ({
      ...parseJsonToClaimDocument(JSON.stringify(unbundledBloodwork), unbundledBloodwork.title),
      format: "sample",
    }),
  },
  {
    key: "duplicate_mri",
    label: "One knee MRI, two charges",
    shortTag: "73721 × 2",
    description: "After one knee MRI, a patient receives a statement listing two $980 scan charges on the same date.",
    buildClaim: () => ({
      ...parseJsonToClaimDocument(JSON.stringify(duplicateMri), duplicateMri.title),
      format: "sample",
    }),
  },
  {
    key: "wrongful_mri_denial",
    label: "Wrongful MRI Denial",
    shortTag: "70553 · CO-50",
    description: "Brain MRI ($3,450.00 vs CMS $316.97) denied CO-50 despite R51.9/G43.909 & imaging clause.",
    buildClaim: () => ({
      ...parseJsonToClaimDocument(JSON.stringify(wrongfulMriDenial), wrongfulMriDenial.title),
      format: "sample",
    }),
  },
];

export function buildCombinedExample(): ClaimDocument {
  const claim = SYNTHETIC_SAMPLE_CASES[2].buildClaim();
  const extraCharges = [
    { line: erUpcoding.lineItems[0], date: "2026-10-23", share: 25_000, description: "Emergency room visit (Level 5)" },
    { line: unbundledBloodwork.lineItems[0], date: "2026-10-23", share: 2_400, description: "Metabolic blood panel" },
    { line: unbundledBloodwork.lineItems[1], date: "2026-10-23", share: 2_200, description: "Calcium test" },
    { line: unbundledBloodwork.lineItems[2], date: "2026-10-23", share: 2_000, description: "Potassium test" },
    { line: wrongfulMriDenial.lineItems[0], date: "2026-10-27", share: 345_000, description: "Brain MRI (insurance denied)" },
  ];
  const lineItems = [
    ...claim.lineItems,
    ...extraCharges.map(({ line, date, share, description }, index): ClaimLineItem => ({
      ...line,
      lineNumber: claim.lineItems.length + index + 1,
      serviceDate: date,
      patientRespMinor: share,
      setting: line.setting === "laboratory" ? "laboratory" : "facility",
      description,
    })),
  ];
  return {
    ...claim,
    id: "sample-combined-review",
    title: "One bill for three visits",
    facility: { ...claim.facility, name: "Riverbend Medical Center (Synthetic)" },
    serviceDateEnd: "2026-10-27",
    totalBilledMinor: lineItems.reduce((total, line) => total + line.billedMinor, 0),
    patientResponsibilityMinor: lineItems.reduce((total, line) => total + (line.patientRespMinor ?? 0), 0),
    rawUnredactedText: undefined,
    diagnosisCodes: [],
    policyClauseIds: ["policy-diagnostic-imaging-necessity"],
    lineItems,
  };
}
