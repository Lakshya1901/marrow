import type { InferenceRouteSource } from "@/types/marrow";

const routeLabels: Record<InferenceRouteSource, string> = {
  on_device: "On this device",
  in_cloud: "Online with personal details removed",
  unknown: "Processing location unavailable",
  deterministic: "Checked on this device",
};

export function InferenceRouteBadge({ source, modelLabel }: {
  source: InferenceRouteSource;
  modelLabel?: string;
}) {
  return (
    <span data-inference-source={source} className="text-xs text-muted">
      {routeLabels[source]}{modelLabel && ` · ${modelLabel}`}
    </span>
  );
}
