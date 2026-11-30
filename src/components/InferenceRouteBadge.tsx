import type { InferenceRouteSource } from "@/types/marrow";

const routeLabels: Record<InferenceRouteSource, string> = {
  on_device: "On this device",
  in_cloud: "Cloud",
  unknown: "Processing location not reported",
  deterministic: "Rules engine on this device",
};

const dotColors: Record<InferenceRouteSource, string> = {
  on_device: "bg-[#6f8a68]",
  in_cloud: "bg-[#86749c]",
  unknown: "bg-muted",
  deterministic: "bg-[#6f8a68]",
};

/** Shows where a result was produced, using only the route the SDK reported. */
export function InferenceRouteBadge({ source, modelLabel }: {
  source: InferenceRouteSource;
  modelLabel?: string;
}) {
  return (
    <span data-inference-source={source}
      className="inline-flex items-center gap-1.5 rounded-full border border-rule bg-paper px-2.5 py-0.5 text-xs text-ink">
      <span className={`size-2 shrink-0 rounded-full ${dotColors[source]}`} aria-hidden="true" />
      {[routeLabels[source], modelLabel, source === "in_cloud" ? "personal details removed" : undefined].filter(Boolean).join(" · ")}
    </span>
  );
}
