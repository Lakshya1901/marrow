import { formatBytes, latestRoute, totalBytesSent, type RouteEntry, type RouteStep } from "@/lib/ai/route-log";
import { InferenceRouteBadge } from "./InferenceRouteBadge";

const stepNames: Record<RouteStep, string> = {
  read_bill: "Read your bill",
  explain_findings: "Explain each finding",
  draft_letter: "Draft your letter",
};
const stepOrder: RouteStep[] = ["read_bill", "explain_findings", "draft_letter"];

function modelLabel(entry: RouteEntry): string | undefined {
  if (!entry.model || entry.reportedSource === "deterministic") return undefined;
  return entry.model === "gemini-nano" ? "Gemini Nano" : entry.model;
}

function RouteRow({ step, entry, pending }: { step: RouteStep; entry?: RouteEntry; pending: string }) {
  const route = entry && entry.status !== "blocked" && !(entry.status === "error" && entry.reportedSource === "unknown") ? entry : undefined;
  const idle = entry?.status === "blocked" ? "Blocked by the privacy check. Nothing was sent."
    : entry?.status === "error" ? "Could not run. Nothing was sent."
      : pending;
  return (
    <li data-route-step={step} data-route-status={entry?.status ?? "pending"}
      className="relative ml-[5px] grid gap-x-4 gap-y-1 border-l border-rule pb-4 pl-5 last:border-transparent last:pb-0 sm:grid-cols-[minmax(0,1fr)_auto]">
      <span aria-hidden="true" className={`absolute -left-[6px] top-1.5 size-2.5 rounded-full border border-action ${route ? "bg-action" : "bg-paper"}`} />
      <div className="min-w-0">
        <p className="text-sm font-medium">{stepNames[step]}</p>
        {route ? <p className="mt-1"><InferenceRouteBadge source={route.reportedSource} modelLabel={modelLabel(route)} /></p>
          : <p className="mt-1 text-sm text-muted">{idle}</p>}
        {entry?.note && <p className="mt-1 text-xs text-muted">{entry.note}</p>}
      </div>
      {route && <p className="text-xs tabular-nums text-muted sm:text-right">
        {route.bytesSent > 0 ? `${formatBytes(route.bytesSent)} sent` : "0 bytes sent"} · {route.durationMs.toLocaleString("en-US")} ms
      </p>}
    </li>
  );
}

/**
 * Shows where each AI step ran, using the route the Firebase AI Logic SDK reported.
 * `pending` says what would happen for steps that have not run yet.
 */
export function PrivacyRouter({ entries, pending }: {
  entries: readonly RouteEntry[];
  pending: Record<RouteStep, string>;
}) {
  const bytes = totalBytesSent(entries);
  return (
    <section aria-labelledby="privacy-router-title" className="mt-5 border border-rule bg-paper p-5 sm:p-6">
      <p className="text-xs uppercase tracking-wide text-muted">Sensitivity-tiered routing</p>
      <h3 id="privacy-router-title" className="marrow-heading mt-1 max-w-[40ch] text-balance text-xl leading-snug sm:text-2xl">
        The more personal the data, the closer to your device it stays.
      </h3>
      <p className="mt-3 text-sm font-medium" data-testid="bytes-sent">
        {bytes === 0
          ? "0 bytes of your bill left this device"
          : `${formatBytes(bytes)} of billing codes left this device, with personal details removed. Your original bill stayed here.`}
      </p>
      <ol className="mt-4" aria-label="Where each step ran">
        {stepOrder.map((step) => <RouteRow key={step} step={step} entry={latestRoute(entries, step)} pending={pending[step]} />)}
      </ol>
    </section>
  );
}
