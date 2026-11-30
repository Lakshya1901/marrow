import erUpcoding from "./er-upcoding.json";
import unbundledBloodwork from "./unbundled-bloodwork.json";
import duplicateMri from "./duplicate-mri.json";
import wrongfulMriDenial from "./wrongful-mri-denial.json";
import { parseJsonToClaimDocument } from "@/lib/parsers/text-json";
import { riverbendStatement } from "@/data/statements";
import { statementToClaim } from "@/lib/statements/to-claim";
import type { ClaimDocument } from "@/types/marrow";

interface SampleCaseMeta {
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
  // The same statement as public/samples/riverbend-statement.pdf, so the example and an upload agree.
  return statementToClaim(riverbendStatement, {
    id: "sample-combined-review",
    title: "One bill for three visits",
    format: "sample",
    policyClauseIds: ["policy-diagnostic-imaging-necessity"],
  });
}
