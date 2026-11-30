import type { InferenceRouteSource } from "@/types/marrow";

export type RouteStep = "read_bill" | "explain_findings" | "draft_letter";
export type RequestedMode = "ONLY_ON_DEVICE" | "PREFER_ON_DEVICE" | "ONLY_IN_CLOUD" | "RULES";
export type RouteStatus = "ok" | "fallback" | "blocked" | "error";

export interface RouteEntry {
  id: string;
  step: RouteStep;
  requestedMode: RequestedMode;
  /** What the Firebase AI Logic SDK reported (or "deterministic" for the rules engine). */
  reportedSource: InferenceRouteSource;
  model: string;
  /** Bytes of outbound prompt. Always 0 for work that stayed on this device. */
  bytesSent: number;
  durationMs: number;
  status: RouteStatus;
  note?: string;
}

export type RouteInput = Omit<RouteEntry, "id" | "bytesSent"> & { bytesSent?: number };

const encoder = new TextEncoder();
let entries: readonly RouteEntry[] = [];
let counter = 0;
const listeners = new Set<() => void>();
const empty: readonly RouteEntry[] = [];

function publish(next: readonly RouteEntry[]) {
  entries = next;
  listeners.forEach((listener) => listener());
}

export function utf8Bytes(text: string): number {
  return encoder.encode(text).length;
}

/** Starts a clock; the returned function gives whole milliseconds elapsed (at least 1). */
export function startRouteClock(): () => number {
  const start = performance.now();
  return () => Math.max(1, Math.round(performance.now() - start));
}

export function recordRoute(input: RouteInput): RouteEntry {
  counter += 1;
  const entry: RouteEntry = { ...input, id: `route-${counter}`, bytesSent: input.bytesSent ?? 0 };
  publish([...entries, entry]);
  return entry;
}

/** Records a bill that was read by the deterministic parser or local OCR on this device. */
export function recordRulesRead(note?: string, durationMs = 1): RouteEntry {
  return recordRoute({
    step: "read_bill",
    requestedMode: "RULES",
    reportedSource: "deterministic",
    model: "rules-engine",
    durationMs,
    status: "ok",
    ...(note ? { note } : {}),
  });
}

/** Starts a new bill. Pass `keepReadBill` to keep the latest on-device read that opened this bill. */
export function resetRouteLog(options: { keepReadBill?: boolean } = {}) {
  const kept = options.keepReadBill
    ? entries.filter((entry) => entry.step === "read_bill" && entry.status === "ok" && entry.reportedSource === "on_device").slice(-1)
    : [];
  publish(kept);
}

export function latestRoute(log: readonly RouteEntry[], step: RouteStep): RouteEntry | undefined {
  return log.findLast((entry) => entry.step === step);
}

export function totalBytesSent(log: readonly RouteEntry[]): number {
  return log.reduce((sum, entry) => sum + entry.bytesSent, 0);
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} ${bytes === 1 ? "byte" : "bytes"}`;
  return `${(bytes / 1024).toFixed(1)} KB`;
}

export function subscribeToRouteLog(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}
export function readRouteLog(): readonly RouteEntry[] { return entries; }
export function readServerRouteLog(): readonly RouteEntry[] { return empty; }
