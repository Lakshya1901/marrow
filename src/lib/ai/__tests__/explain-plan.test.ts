import { describe, expect, it } from "vitest";
import { cloudConsent, decideAutoRun, explainAction, type ExplainContext } from "../explain-plan";

const base: ExplainContext = {
  isSample: false,
  nanoState: "available",
  cloudHelpEnabled: true,
  summaryIsSafe: true,
  hasAi: true,
  hasFindings: true,
  consentChoice: null,
};
const ctx = (overrides: Partial<ExplainContext>): ExplainContext => ({ ...base, ...overrides });

describe("cloud consent", () => {
  it("is never on by default for a person's own bill", () => {
    for (const nanoState of ["available", "downloadable", "downloading", "unavailable", "checking"] as const) {
      expect(cloudConsent(ctx({ nanoState }))).toBe(false);
    }
  });

  it("is pre-checked only for a sample bill when Nano is unavailable and cloud help is on", () => {
    expect(cloudConsent(ctx({ isSample: true, nanoState: "unavailable" }))).toBe(true);
    expect(cloudConsent(ctx({ isSample: true, nanoState: "available" }))).toBe(false);
    expect(cloudConsent(ctx({ isSample: true, nanoState: "unavailable", cloudHelpEnabled: false }))).toBe(false);
  });

  it("follows an explicit choice either way, unless cloud help is off", () => {
    expect(cloudConsent(ctx({ isSample: true, nanoState: "unavailable", consentChoice: false }))).toBe(false);
    expect(cloudConsent(ctx({ nanoState: "unavailable", consentChoice: true }))).toBe(true);
    expect(cloudConsent(ctx({ nanoState: "unavailable", consentChoice: true, cloudHelpEnabled: false }))).toBe(false);
  });
});

describe("auto-run", () => {
  it("runs on device whenever Nano is ready", () => {
    expect(decideAutoRun(ctx({}))).toBe("on_device");
    expect(decideAutoRun(ctx({ isSample: true }))).toBe("on_device");
  });

  it("runs in the cloud automatically only for a sample with consent", () => {
    expect(decideAutoRun(ctx({ isSample: true, nanoState: "unavailable" }))).toBe("cloud");
    expect(decideAutoRun(ctx({ isSample: true, nanoState: "unavailable", consentChoice: false }))).toBe("none");
    expect(decideAutoRun(ctx({ nanoState: "unavailable" }))).toBe("none");
    expect(decideAutoRun(ctx({ nanoState: "unavailable", consentChoice: true }))).toBe("none");
  });

  it("waits while Nano is checking or downloading", () => {
    for (const nanoState of ["checking", "downloadable", "downloading"] as const) {
      expect(decideAutoRun(ctx({ isSample: true, nanoState }))).toBe("none");
    }
  });

  it("does nothing without findings, Firebase AI or a safe summary", () => {
    expect(decideAutoRun(ctx({ hasFindings: false }))).toBe("none");
    expect(decideAutoRun(ctx({ hasAi: false }))).toBe("none");
    expect(decideAutoRun(ctx({ summaryIsSafe: false }))).toBe("none");
  });
});

describe("explain action", () => {
  it("labels the button by Nano state", () => {
    expect(explainAction(ctx({})).label).toBe("Explain on this device (Gemini Nano)");
    expect(explainAction(ctx({ nanoState: "downloadable" }))).toMatchObject({ kind: "download_model", label: "Download the private model (one time)" });
    expect(explainAction(ctx({ nanoState: "downloading" })).kind).toBe("download_model");
    expect(explainAction(ctx({ nanoState: "unavailable", consentChoice: true }))).toMatchObject({
      kind: "run_hybrid", label: "Explain with hybrid AI (falls back to Gemini in the cloud)",
    });
    expect(explainAction(ctx({ nanoState: "unavailable" })).kind).toBe("unsupported");
    expect(explainAction(ctx({ nanoState: "checking" })).kind).toBe("checking");
  });
});
