import { z } from "zod";
import bundled from "@/data/verified-portals.json";
import { initializeMarrowFirebase } from "./client";

const portalsSchema = z.object({
  appeals: z.literal(bundled.appeals),
  cms: z.literal(bundled.cms),
  stateDirectory: z.literal(bundled.stateDirectory),
  datasetNote: z.string().min(1).max(240),
}).strict();

export const bundledPortals = { data: bundled, source: "Bundled fallback" } as const;

export async function loadVerifiedPortals() {
  try {
    const { app } = await initializeMarrowFirebase();
    if (!app) return bundledPortals;
    const { doc, getDoc, getFirestore } = await import("firebase/firestore/lite");
    const snapshot = await getDoc(doc(getFirestore(app), "publicCatalog", "verifiedPortals"));
    return { data: portalsSchema.parse(snapshot.data()), source: "Cloud Firestore live" as const };
  } catch {
    return bundledPortals;
  }
}
