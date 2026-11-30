import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  formatBytes,
  latestRoute,
  readRouteLog,
  recordRoute,
  recordRulesRead,
  resetRouteLog,
  subscribeToRouteLog,
  totalBytesSent,
  utf8Bytes,
} from "../route-log";

beforeEach(() => resetRouteLog());

describe("route log", () => {
  it("records a deterministic read with zero bytes sent", () => {
    const entry = recordRulesRead("Scanned text read with on-device OCR.");
    expect(entry).toMatchObject({
      step: "read_bill", requestedMode: "RULES", reportedSource: "deterministic", bytesSent: 0, status: "ok",
    });
    expect(readRouteLog()).toEqual([entry]);
  });

  it("notifies subscribers and hands out a new snapshot for each change", () => {
    const listener = vi.fn();
    const stop = subscribeToRouteLog(listener);
    const before = readRouteLog();
    recordRulesRead();
    expect(listener).toHaveBeenCalledTimes(1);
    expect(readRouteLog()).not.toBe(before);
    stop();
    recordRulesRead();
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it("counts the UTF-8 length of the outbound prompt, not the string length", () => {
    expect(utf8Bytes("abc")).toBe(3);
    expect(utf8Bytes("é€")).toBe(5);
    recordRoute({ step: "draft_letter", requestedMode: "ONLY_IN_CLOUD", reportedSource: "in_cloud", model: "m", bytesSent: utf8Bytes("é€"), durationMs: 5, status: "ok" });
    recordRoute({ step: "explain_findings", requestedMode: "PREFER_ON_DEVICE", reportedSource: "on_device", model: "gemini-nano", durationMs: 9, status: "ok" });
    expect(totalBytesSent(readRouteLog())).toBe(5);
  });

  it("returns the latest entry for a step", () => {
    recordRoute({ step: "explain_findings", requestedMode: "PREFER_ON_DEVICE", reportedSource: "unknown", model: "", durationMs: 1, status: "fallback" });
    const second = recordRoute({ step: "explain_findings", requestedMode: "ONLY_IN_CLOUD", reportedSource: "in_cloud", model: "m", durationMs: 1, status: "ok" });
    expect(latestRoute(readRouteLog(), "explain_findings")).toBe(second);
    expect(latestRoute(readRouteLog(), "draft_letter")).toBeUndefined();
  });

  it("resets for a new bill and keeps only a successful on-device read when asked", () => {
    recordRoute({ step: "read_bill", requestedMode: "ONLY_ON_DEVICE", reportedSource: "on_device", model: "gemini-nano", durationMs: 40, status: "ok" });
    recordRoute({ step: "explain_findings", requestedMode: "ONLY_ON_DEVICE", reportedSource: "on_device", model: "gemini-nano", durationMs: 40, status: "ok" });
    resetRouteLog({ keepReadBill: true });
    expect(readRouteLog().map((entry) => entry.step)).toEqual(["read_bill"]);
    resetRouteLog();
    expect(readRouteLog()).toEqual([]);
  });

  it("formats byte counts", () => {
    expect(formatBytes(0)).toBe("0 bytes");
    expect(formatBytes(1)).toBe("1 byte");
    expect(formatBytes(2048)).toBe("2.0 KB");
  });
});
