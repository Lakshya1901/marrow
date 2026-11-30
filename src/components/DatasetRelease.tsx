"use client";

import { useState } from "react";
import { z } from "zod";
import bundled from "@/data/dataset-release.json";
import { initializeMarrowFirebase } from "@/lib/firebase/client";

const releaseSchema = z.object({
  version: z.string().regex(/^\d{4}\.\d{2}(\.\d+)?$/),
  publishedOn: z.string().date(),
  notice: z.string().min(1).max(240),
}).strict();

export function DatasetRelease() {
  const [release, setRelease] = useState(bundled);
  const [status, setStatus] = useState<"bundled" | "loading" | "firestore" | "unavailable">("bundled");

  async function checkRelease() {
    setStatus("loading");
    const timeout = AbortSignal.timeout(5_000);
    const stop = new Promise<never>((_, reject) => {
      timeout.addEventListener("abort", () => reject(timeout.reason), { once: true });
    });

    try {
      const lookup = async () => {
        const { app } = await initializeMarrowFirebase();
        if (!app) throw new Error("Firebase is unavailable.");
        const { doc, getDoc, getFirestore } = await import("firebase/firestore/lite");
        const snapshot = await getDoc(doc(getFirestore(app), "publicCatalog", "datasetRelease"));
        return releaseSchema.parse(snapshot.data());
      };
      setRelease(await Promise.race([lookup(), stop]));
      setStatus("firestore");
    } catch {
      setRelease(bundled);
      setStatus("unavailable");
    }
  }

  return (
    <div className="border border-rule bg-sheet p-4 text-sm">
      <p className="font-semibold">Dataset release {release.version} <span className="font-normal text-muted">· {release.publishedOn}</span></p>
      <p className="mt-1 text-muted">{release.notice}</p>
      <button type="button" disabled={status === "loading"} onClick={() => void checkRelease()}
        className="min-h-11 text-action underline underline-offset-4 disabled:text-muted">Check public dataset release</button>
      <p role="status" className="text-muted">
        {{ bundled: "Bundled with this app", loading: "Checking Cloud Firestore…", firestore: "Release metadata from Cloud Firestore", unavailable: "Cloud catalog unavailable. Showing the bundled release." }[status]}
      </p>
    </div>
  );
}
