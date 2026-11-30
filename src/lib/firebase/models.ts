export const DEFAULT_CLOUD_MODEL = "gemini-3.5-flash-lite";

export function allowlistedCloudModel(value: string) {
  return [DEFAULT_CLOUD_MODEL, "gemini-3.8-flash"].includes(value) ? value : DEFAULT_CLOUD_MODEL;
}
