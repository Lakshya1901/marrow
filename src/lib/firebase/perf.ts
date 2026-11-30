import type { FirebaseApp } from "firebase/app";

export const timingLabels = {
  marrow_deterministic_audit: "Billing rules",
  marrow_local_ocr: "Local OCR",
  marrow_nano_availability: "Gemini Nano availability",
  marrow_feature_a_on_device: "On-device extraction",
  marrow_feature_b_hybrid: "Hybrid explanation",
  marrow_feature_c_cloud: "Cloud wording",
} as const;

type TimingName = keyof typeof timingLabels;
type Timings = Partial<Record<TimingName, number>>;
let timings: Timings = {};
let sdk: Promise<{ record: (name: TimingName, start: number, duration: number) => void } | null> | undefined;
const listeners = new Set<() => void>();

export function enablePerformance(app: FirebaseApp) {
  if (typeof window === "undefined") return;
  sdk ??= import("firebase/performance").then(({ initializePerformance, trace }) => {
    const perf = initializePerformance(app, { instrumentationEnabled: false, dataCollectionEnabled: true });
    return { record: (name: TimingName, start: number, duration: number) => trace(perf, name).record(start, duration) };
  }).catch(() => null);
}

export function startTiming(name: TimingName) {
  if (typeof window === "undefined") return () => {};
  const start = performance.now();
  return () => {
    const duration = Math.max(1, Math.round(performance.now() - start));
    queueMicrotask(() => {
      timings = { ...timings, [name]: duration };
      listeners.forEach((listener) => listener());
    });
    void sdk?.then((client) => client?.record(name, performance.timeOrigin + start, duration)).catch(() => {});
  };
}

export async function measure<T>(name: TimingName, operation: () => Promise<T>): Promise<T> {
  const end = startTiming(name);
  try {
    return await operation();
  } finally {
    end();
  }
}

export function subscribeToTimings(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}
export function readTimings() { return timings; }
const empty: Timings = {};
export function readServerTimings() { return empty; }
