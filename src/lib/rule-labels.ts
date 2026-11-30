import type { AuditFlag } from "@/types/marrow";

/** Plain names for each audit rule, for anything a patient or judge reads. */
export const ruleLabels: Record<AuditFlag["ruleId"], string> = {
  RULE_1_DUPLICATE_CHARGE: "Possible duplicate",
  RULE_2_BENCHMARK_SPIKE: "Above published rate",
  RULE_3_NCCI_UNBUNDLING: "Charges that belong together",
  RULE_4_ER_ACUITY_MISMATCH: "ER level question",
  RULE_5_WRONGFUL_DENIAL: "Denied claim",
};
