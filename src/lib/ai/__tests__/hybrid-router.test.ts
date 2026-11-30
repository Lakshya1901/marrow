import { afterEach, describe, expect, it, vi } from "vitest";
import { getGenerativeModel, InferenceMode, type AI } from "firebase/ai";
import { SYNTHETIC_SAMPLE_CASES } from "@/data/fixtures/sample-cases";
import { runDeterministicAudit } from "@/lib/audit/engine";
import { redactClaimDocument, validateSerializedOutboundPayload } from "@/lib/privacy/redactor";
import {
  buildSanitizedCloudPayload,
  runFeatureAOnDeviceExtraction,
  runFeatureBLineTriage,
  runFeatureCPolicyCrossCheckAndDraft,
} from "../hybrid-router";

vi.mock("firebase/ai", async (importOriginal) => ({
  ...await importOriginal<typeof import("firebase/ai")>(),
  getGenerativeModel: vi.fn(),
}));

const rawMarker = "sample-private@example.invalid";
const ai = {} as AI;

afterEach(() => {
  vi.resetAllMocks();
  vi.unstubAllGlobals();
});

describe("hybrid inference privacy boundary", () => {
  it("keeps identifiers, dates and free-form evidence out of both cloud-capable prompts", async () => {
    const claim = SYNTHETIC_SAMPLE_CASES[2].buildClaim();
    claim.id = rawMarker;
    claim.lineItems[0].id = rawMarker;
    claim.customPolicyClauseText = rawMarker;
    const summary = redactClaimDocument(claim).redactedSummary;
    const report = runDeterministicAudit(claim);
    report.flags[0].title = rawMarker;
    report.flags[0].forensicSummary = `Patient details: ${rawMarker} on 2026-06-18`;
    const generateContent = vi.fn().mockResolvedValue({ response: { text: () => '{"summary":"Ask about the matching charges."}', inferenceSource: "unrecognized_future_route" } });
    vi.mocked(getGenerativeModel).mockReturnValue({ generateContent } as unknown as ReturnType<typeof getGenerativeModel>);

    const explanation = await runFeatureBLineTriage(ai, summary, report, true);
    await runFeatureCPolicyCrossCheckAndDraft(ai, summary, report);

    expect(explanation.result?.inferenceSource).toBe("unknown");
    expect(getGenerativeModel).toHaveBeenNthCalledWith(1, ai, expect.objectContaining({ mode: InferenceMode.PREFER_ON_DEVICE }));
    expect(getGenerativeModel).toHaveBeenNthCalledWith(2, ai, expect.objectContaining({ mode: InferenceMode.ONLY_IN_CLOUD }));
    expect(generateContent).toHaveBeenCalledTimes(2);
    for (const [prompt] of generateContent.mock.calls) {
      expect(prompt).toContain(claim.lineItems[0].cptCode);
      expect(prompt).not.toContain(rawMarker);
      expect(prompt).not.toContain("2026-06-18");
    }
    summary.lineItems[0].description = rawMarker;
    expect((await runFeatureBLineTriage(ai, summary, report, true)).ok).toBe(false);
    expect(generateContent).toHaveBeenCalledTimes(2);
  });

  it.each([
    "SSN 000-00-0000",
    rawMarker,
    "(555) 011-0000",
    "Member ID: DEMO-1234",
    "2026-06-18",
    "06/18/2026",
    "patient owes $50",
    "guarantor",
  ])("blocks restricted input before either dispatcher generates content (%s)", async (restricted) => {
    const claim = SYNTHETIC_SAMPLE_CASES[2].buildClaim();
    const report = runDeterministicAudit(claim);
    const { redactedSummary } = redactClaimDocument(claim);
    const generateContent = vi.fn();
    vi.mocked(getGenerativeModel).mockReturnValue({ generateContent } as unknown as ReturnType<typeof getGenerativeModel>);

    const fromDescription = { ...redactedSummary, lineItems: redactedSummary.lineItems.map((line) => ({ ...line, description: restricted })) };
    expect((await runFeatureBLineTriage(ai, fromDescription, report, true)).ok).toBe(false);
    expect((await runFeatureCPolicyCrossCheckAndDraft(ai, fromDescription, report)).ok).toBe(false);
    expect((await runFeatureCPolicyCrossCheckAndDraft(ai, redactedSummary, report, [restricted])).ok).toBe(false);

    const invalidFinding = { ...report, flags: [{ ...report.flags[0], ruleId: restricted as typeof report.flags[0]["ruleId"] }] };
    expect((await runFeatureBLineTriage(ai, redactedSummary, invalidFinding, true)).ok).toBe(false);
    expect((await runFeatureCPolicyCrossCheckAndDraft(ai, redactedSummary, invalidFinding)).ok).toBe(false);
    expect(generateContent).not.toHaveBeenCalled();
  });

  it("validates the exact serialized payload and rejects escaped identifiers and unknown keys", async () => {
    const claim = SYNTHETIC_SAMPLE_CASES[2].buildClaim();
    const report = runDeterministicAudit(claim);
    const { redactedSummary } = redactClaimDocument(claim);
    const clauses = ["Imaging coverage may require prior authorization."];
    const payload = buildSanitizedCloudPayload(redactedSummary, report, { policyClauses: clauses });
    expect(validateSerializedOutboundPayload(payload).valid).toBe(true);
    expect(validateSerializedOutboundPayload(payload.replace(clauses[0], rawMarker.replace("@", "\\u0040"))).valid).toBe(false);
    expect(validateSerializedOutboundPayload(payload.replace('"hasEvidence"', '"unapprovedField"')).valid).toBe(false);
    const generateContent = vi.fn().mockResolvedValue({ response: { text: () => "{}" } });
    vi.mocked(getGenerativeModel).mockReturnValue({ generateContent } as unknown as ReturnType<typeof getGenerativeModel>);
    expect((await runFeatureCPolicyCrossCheckAndDraft(ai, redactedSummary, report, clauses)).ok).toBe(true);
    expect(generateContent.mock.calls[0][0].endsWith(payload)).toBe(true);
  });

  it("keeps raw extraction device-only even after a model failure", async () => {
    vi.stubGlobal("window", { LanguageModel: { availability: async () => "available" } });
    const generateContent = vi.fn().mockRejectedValue(new Error("reader unavailable"));
    vi.mocked(getGenerativeModel).mockReturnValue({ generateContent } as unknown as ReturnType<typeof getGenerativeModel>);
    const result = await runFeatureAOnDeviceExtraction(ai, {
      filename: "test.png",
      inlineImages: [{ mimeType: "image/png", dataBase64: "c3ludGhldGlj" }],
    });
    expect(result.ok).toBe(false);
    expect(getGenerativeModel).toHaveBeenCalledExactlyOnceWith(ai, expect.objectContaining({ mode: InferenceMode.ONLY_ON_DEVICE }));
    expect(generateContent).toHaveBeenCalledTimes(1);
  });
});

it("retries malformed device output once with the same validated prompt", async () => {
  const claim = SYNTHETIC_SAMPLE_CASES[2].buildClaim();
  const report = runDeterministicAudit(claim);
  const { redactedSummary } = redactClaimDocument(claim);
  const generateContent = vi.fn()
    .mockResolvedValueOnce({ response: { text: () => "I could not explain this.", inferenceSource: "on_device" } })
    .mockResolvedValueOnce({ response: { text: () => 'Here is the result:\n```json\n{"summary":"Ask whether both charges belong."}\n```', inferenceSource: "in_cloud" } });
  vi.mocked(getGenerativeModel).mockReturnValue({ generateContent } as unknown as ReturnType<typeof getGenerativeModel>);

  const result = await runFeatureBLineTriage(ai, redactedSummary, report, true);
  expect(result.result).toMatchObject({ summary: "Ask whether both charges belong.", inferenceSource: "in_cloud" });
  expect(getGenerativeModel).toHaveBeenNthCalledWith(1, ai, expect.objectContaining({ mode: InferenceMode.PREFER_ON_DEVICE }));
  expect(getGenerativeModel).toHaveBeenNthCalledWith(2, ai, expect.objectContaining({ mode: InferenceMode.ONLY_IN_CLOUD }));
  expect(generateContent.mock.calls[0][0]).toBe(generateContent.mock.calls[1][0]);
});

it("keeps an explanation on-device when cloud fallback was not authorized", async () => {
  const claim = SYNTHETIC_SAMPLE_CASES[2].buildClaim();
  const report = runDeterministicAudit(claim);
  const { redactedSummary } = redactClaimDocument(claim);
  const generateContent = vi.fn().mockRejectedValue(new Error("Nano unavailable"));
  vi.mocked(getGenerativeModel).mockReturnValue({ generateContent } as unknown as ReturnType<typeof getGenerativeModel>);

  expect((await runFeatureBLineTriage(ai, redactedSummary, report, false)).ok).toBe(false);
  expect(getGenerativeModel).toHaveBeenCalledExactlyOnceWith(ai, expect.objectContaining({ mode: InferenceMode.ONLY_ON_DEVICE }));
});

it("restricts Remote Config model selections to supported IDs", async () => {
  const { allowlistedCloudModel } = await import("@/lib/firebase/models");
  expect(allowlistedCloudModel("gemini-3.8-flash")).toBe("gemini-3.8-flash");
  expect(allowlistedCloudModel("gemini-2.5-flash")).toBe("gemini-3.5-flash-lite");
  expect(allowlistedCloudModel("arbitrary-model")).toBe("gemini-3.5-flash-lite");
});
