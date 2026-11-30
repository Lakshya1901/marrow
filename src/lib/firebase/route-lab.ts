"use client";

import { getGenerativeModel, InferenceMode, InferenceSource, type AI } from "firebase/ai";
import { checkOnDeviceNanoAvailability } from "@/lib/ai/hybrid-router";
import { validateSerializedOutboundPayload } from "@/lib/privacy/redactor";

export type RouteLabMode = "ONLY_ON_DEVICE" | "PREFER_ON_DEVICE" | "ONLY_IN_CLOUD";
export type RouteLabRoute = "on_device" | "in_cloud" | "unknown";

export interface RouteLabResult {
  mode: RouteLabMode;
  /** The route the SDK reported for the response. `null` when no call was made. */
  route: RouteLabRoute | null;
  model: string;
  bytesSent: number;
  durationMs: number;
  text: string;
  /** True when "Simulate no Nano" skipped the on-device attempt. */
  simulated: boolean;
}

export const routeLabModes: ReadonlyArray<{ mode: RouteLabMode; label: string; description: string; usesCloud: boolean }> = [
  { mode: "ONLY_ON_DEVICE", label: "ONLY_ON_DEVICE", description: "Gemini Nano only. The SDK never calls the cloud for this mode.", usesCloud: false },
  { mode: "PREFER_ON_DEVICE", label: "PREFER_ON_DEVICE", description: "Gemini Nano first. The SDK falls back to cloud Gemini when Nano is unavailable.", usesCloud: true },
  { mode: "ONLY_IN_CLOUD", label: "ONLY_IN_CLOUD", description: "Cloud Gemini only, through App Check.", usesCloud: true },
];

/** A fictional, de-identified payload in the same shape the review sends: one duplicated scan and one lab test. */
export const ROUTE_LAB_PAYLOAD = JSON.stringify({
  country: "US",
  currency: "USD",
  lines: [
    { number: 1, codes: ["73721"], diagnoses: [], adjustments: [], billedMinor: null, units: 1 },
    { number: 2, codes: ["73721"], diagnoses: [], adjustments: [], billedMinor: null, units: 1 },
    { number: 3, codes: ["85025"], diagnoses: [], adjustments: [], billedMinor: null, units: 1 },
  ],
  findings: [{ rule: "RULE_1_DUPLICATE_CHARGE", lines: [1, 2], hasEvidence: true, differenceMinor: null }],
}, null, 2);

export const ROUTE_LAB_PROMPT = [
  "Explain the pre-computed billing finding in two plain sentences. Do not invent charges or state amounts, dates, names or identifiable details.",
  `REDACTED AUDIT PAYLOAD:\n${ROUTE_LAB_PAYLOAD}`,
].join("\n");

export function utf8Bytes(text: string): number {
  return new TextEncoder().encode(text).length;
}

function reportedRoute(raw: unknown): RouteLabRoute {
  if (raw === InferenceSource.ON_DEVICE) return "on_device";
  if (raw === InferenceSource.IN_CLOUD) return "in_cloud";
  return "unknown";
}

function describeError(error: unknown) {
  return error instanceof Error ? error.message : String(error);
}

/**
 * Sends the fixed payload through one hybrid mode and reports what the SDK says happened.
 * `simulateNoNano` runs PREFER_ON_DEVICE as cloud-only, to show the fallback in browsers without Nano.
 */
export async function runRouteLab(
  ai: AI,
  mode: RouteLabMode,
  options: { cloudModel: string; simulateNoNano: boolean },
): Promise<RouteLabResult> {
  const { cloudModel, simulateNoNano } = options;
  const cloudOnly = mode === "ONLY_IN_CLOUD" || (mode === "PREFER_ON_DEVICE" && simulateNoNano);
  const model = mode === "ONLY_ON_DEVICE" ? "gemini-nano" : cloudModel;
  const skipped = (text: string): RouteLabResult => ({ mode, route: null, model, bytesSent: 0, durationMs: 0, text, simulated: false });

  if (!validateSerializedOutboundPayload(ROUTE_LAB_PAYLOAD).valid) return skipped("The fixed payload failed the privacy validator, so nothing was sent.");
  if (!cloudOnly) {
    const nano = await checkOnDeviceNanoAvailability();
    if (mode === "ONLY_ON_DEVICE" && nano !== "available") {
      return skipped(`Gemini Nano is "${nano}" in this browser. In this mode the SDK has no cloud fallback, so nothing was sent.`);
    }
  }

  const cloud = { model: cloudModel, generationConfig: { temperature: 0.2 } };
  const generative = cloudOnly
    ? getGenerativeModel(ai, { mode: InferenceMode.ONLY_IN_CLOUD, inCloudParams: cloud })
    : getGenerativeModel(ai, {
      mode: mode === "ONLY_ON_DEVICE" ? InferenceMode.ONLY_ON_DEVICE : InferenceMode.PREFER_ON_DEVICE,
      ...(mode === "PREFER_ON_DEVICE" ? { inCloudParams: cloud } : {}),
      onDeviceParams: { createOptions: { expectedInputs: [{ type: "text", languages: ["en"] }], expectedOutputs: [{ type: "text", languages: ["en"] }] } },
    });

  const started = performance.now();
  try {
    const { response } = await generative.generateContent(ROUTE_LAB_PROMPT);
    const route = reportedRoute(response.inferenceSource);
    const text = response.text().trim();
    return {
      mode,
      route,
      model: route === "on_device" ? "gemini-nano" : cloudModel,
      bytesSent: route === "on_device" ? 0 : utf8Bytes(ROUTE_LAB_PROMPT),
      durationMs: Math.max(1, Math.round(performance.now() - started)),
      text: text.length > 400 ? `${text.slice(0, 397)}...` : text || "The model returned no text.",
      simulated: mode === "PREFER_ON_DEVICE" && simulateNoNano,
    };
  } catch (error) {
    return { ...skipped(`The call failed: ${describeError(error)}`), durationMs: Math.max(1, Math.round(performance.now() - started)) };
  }
}
