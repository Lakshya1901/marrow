"use client";

import { useSyncExternalStore } from "react";
import { readServerTimings, readTimings, subscribeToTimings, timingLabels } from "@/lib/firebase/perf";

export function SessionTimings() {
  const timings = useSyncExternalStore(subscribeToTimings, readTimings, readServerTimings);
  const entries = Object.entries(timingLabels) as [keyof typeof timingLabels, string][];
  return (
    <dl className="my-3 grid gap-2 text-sm sm:grid-cols-2">
      {entries.map(([key, label]) => <div key={key}>
        <dt>{label}</dt>
        <dd className="tabular-nums text-muted">{timings[key] == null ? "No measurement yet" : `${timings[key]} ms`}</dd>
      </div>)}
    </dl>
  );
}
