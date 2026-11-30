import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getGenerativeModel, type AI } from "firebase/ai";
import { SYNTHETIC_SAMPLE_CASES } from "@/data/fixtures/sample-cases";
import { runDeterministicAudit } from "@/lib/audit/engine";
import { redactClaimDocument } from "@/lib/privacy/redactor";
import { runFeatureBLineTriage, runFeatureCPolicyCrossCheckAndDraft } from "../hybrid-router";
import { readRouteLog, resetRouteLog, utf8Bytes } from "../route-log";

vi.mock("firebase/ai", async (importOriginal) => ({
  ...await importOriginal<typeof import("firebase/ai")>(),
  getGenerativeModel: vi.fn(),
}));

const ai = {} as AI;
const asModel = (value: unknown) => value as ReturnType<typeof getGenerativeModel>;

function setup() {
  const claim = SYNTHETIC_SAMPLE_CASES[2].buildClaim();
  const report = runDeterministicAudit(claim);
  const { redactedSummary } = redactClaimDocument(claim);
  const flaggedId = report.flags[0].affectedLineIds[0];
  const line = redactedSummary.lineItems.find((item) => item.id === flaggedId)!;
  return { report, redactedSummary, line };
}

beforeEach(() => resetRouteLog());
afterEach(() => vi.resetAllMocks());

describe("route recording", () => {
  it("streams an explanation, validates each item and records an on-device route with no bytes sent", async () => {
    const { report, redactedSummary, line } = setup();
    const reply = JSON.stringify({
      summary: "These charges may repeat. You were billed $490.00.",
      items: [
        { line: line.lineNumber, plainEnglish: "This service may be listed twice on 2026-06-18.", whatToAsk: "Was it done twice?" },
        { line: 999, plainEnglish: "Invented line.", whatToAsk: "Why?" },
      ],
    });
    const progress: string[] = [];
    const generateContentStream = vi.fn().mockResolvedValue({
      stream: (async function* () { yield { text: () => reply.slice(0, 20) }; yield { text: () => reply.slice(20) }; })(),
      response: Promise.resolve({ text: () => reply, inferenceSource: "on_device" }),
    });
    vi.mocked(getGenerativeModel).mockReturnValue(asModel({ generateContentStream }));

    const outcome = await runFeatureBLineTriage(ai, redactedSummary, report, false, undefined, { onProgress: (text) => progress.push(text) });

    expect(outcome.result?.inferenceSource).toBe("on_device");
    expect(outcome.result?.items).toEqual([expect.objectContaining({ lineId: line.id, cptCode: line.cptCode, nextStepQuestion: "Was it done twice?" })]);
    expect(JSON.stringify(outcome.result)).not.toMatch(/490|2026/);
    expect(progress.at(-1)).toBe(reply);
    expect(readRouteLog()).toEqual([expect.objectContaining({
      step: "explain_findings", requestedMode: "ONLY_ON_DEVICE", reportedSource: "on_device", model: "gemini-nano", bytesSent: 0, status: "ok",
    })]);
  });

  it("falls back to a single request when streaming fails and counts cloud bytes from the SDK-reported route", async () => {
    const { report, redactedSummary } = setup();
    const generateContent = vi.fn().mockResolvedValue({ response: { text: () => '{"summary":"Ask about the repeat.","items":[]}', inferenceSource: "in_cloud" } });
    vi.mocked(getGenerativeModel).mockReturnValue(asModel({ generateContentStream: vi.fn().mockRejectedValue(new Error("no stream")), generateContent }));

    const outcome = await runFeatureBLineTriage(ai, redactedSummary, report, true);

    expect(outcome.ok).toBe(true);
    const [entry] = readRouteLog();
    expect(entry).toMatchObject({ requestedMode: "PREFER_ON_DEVICE", reportedSource: "in_cloud", status: "fallback" });
    expect(entry.bytesSent).toBe(utf8Bytes(generateContent.mock.calls[0][0]));
  });

  it("records a blocked entry when a privacy validator stops the call", async () => {
    const { report, redactedSummary } = setup();
    const unsafe = { ...redactedSummary, lineItems: redactedSummary.lineItems.map((item) => ({ ...item, description: "Member ID: DEMO-1234" })) };
    const generateContent = vi.fn();
    vi.mocked(getGenerativeModel).mockReturnValue(asModel({ generateContent }));

    expect((await runFeatureBLineTriage(ai, unsafe, report, true)).ok).toBe(false);
    expect((await runFeatureCPolicyCrossCheckAndDraft(ai, unsafe, report)).ok).toBe(false);

    expect(generateContent).not.toHaveBeenCalled();
    expect(readRouteLog()).toEqual([
      expect.objectContaining({ step: "explain_findings", status: "blocked", bytesSent: 0 }),
      expect.objectContaining({ step: "draft_letter", requestedMode: "ONLY_IN_CLOUD", status: "blocked", bytesSent: 0 }),
    ]);
  });

  it("records the letter request with the UTF-8 size of the outbound prompt", async () => {
    const { report, redactedSummary } = setup();
    const generateContent = vi.fn().mockResolvedValue({ response: { text: () => "{}", inferenceSource: "in_cloud" } });
    vi.mocked(getGenerativeModel).mockReturnValue(asModel({ generateContent }));

    await runFeatureCPolicyCrossCheckAndDraft(ai, redactedSummary, report);

    expect(readRouteLog()).toEqual([expect.objectContaining({
      step: "draft_letter", requestedMode: "ONLY_IN_CLOUD", reportedSource: "in_cloud", status: "ok",
      bytesSent: utf8Bytes(generateContent.mock.calls[0][0]),
    })]);
  });

  it("records a failed letter request without claiming a route", async () => {
    const { report, redactedSummary } = setup();
    vi.mocked(getGenerativeModel).mockReturnValue(asModel({ generateContent: vi.fn().mockRejectedValue(new Error("offline")) }));

    expect((await runFeatureCPolicyCrossCheckAndDraft(ai, redactedSummary, report)).ok).toBe(false);
    expect(readRouteLog()).toEqual([expect.objectContaining({ step: "draft_letter", reportedSource: "unknown", status: "error" })]);
  });
});
