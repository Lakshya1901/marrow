import type { NanoAvailabilityState } from "./hybrid-router";

export interface ExplainContext {
  /** True for the built-in fictional example bills. */
  isSample: boolean;
  nanoState: NanoAvailabilityState;
  /** Firebase Remote Config and App Check allow cloud help. */
  cloudHelpEnabled: boolean;
  /** The reviewed summary passed every privacy check. */
  summaryIsSafe: boolean;
  hasAi: boolean;
  hasFindings: boolean;
  /** The person's own choice for the cloud fallback box, or null if they have not touched it. */
  consentChoice: boolean | null;
}

/** Only fictional sample bills get a pre-checked box, and only when Nano cannot run. */
export function cloudConsent(context: ExplainContext): boolean {
  if (!context.cloudHelpEnabled) return false;
  if (context.consentChoice !== null) return context.consentChoice;
  return context.isSample && context.nanoState === "unavailable";
}

export type AutoRun = "none" | "on_device" | "cloud";

/**
 * Decides whether to explain without a click. Cloud is never automatic for a person's own bill.
 */
export function decideAutoRun(context: ExplainContext): AutoRun {
  if (!context.hasAi || !context.hasFindings || !context.summaryIsSafe) return "none";
  if (context.nanoState === "available") return "on_device";
  if (context.nanoState === "unavailable" && context.isSample && cloudConsent(context)) return "cloud";
  return "none";
}

export type ExplainAction =
  | { kind: "checking"; label: string }
  | { kind: "run_on_device"; label: string }
  | { kind: "download_model"; label: string }
  | { kind: "run_hybrid"; label: string }
  | { kind: "unsupported"; label: string };

export function explainAction(context: ExplainContext): ExplainAction {
  switch (context.nanoState) {
    case "checking":
      return { kind: "checking", label: "Checking this device…" };
    case "available":
      return { kind: "run_on_device", label: "Explain on this device (Gemini Nano)" };
    case "downloadable":
    case "downloading":
      return { kind: "download_model", label: "Download the private model (one time)" };
    case "unavailable":
      return cloudConsent(context)
        ? { kind: "run_hybrid", label: "Explain with hybrid AI (falls back to Gemini in the cloud)" }
        : { kind: "unsupported", label: "Gemini Nano is not available here" };
  }
}
