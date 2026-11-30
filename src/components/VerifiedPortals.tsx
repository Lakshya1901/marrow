"use client";

import { useState } from "react";
import { bundledPortals, loadVerifiedPortals } from "@/lib/firebase/catalog";

export function VerifiedPortals({ compact = false }: { compact?: boolean }) {
  const [catalog, setCatalog] = useState<Awaited<ReturnType<typeof loadVerifiedPortals>>>(bundledPortals);
  const [checking, setChecking] = useState(false);
  async function check() {
    setChecking(true);
    try { setCatalog(await loadVerifiedPortals()); }
    finally { setChecking(false); }
  }
  return <div className="space-y-2 text-sm">
    <div className="flex flex-wrap gap-x-4 gap-y-2">
      <a className="underline" href={catalog.data.appeals}>HealthCare.gov appeals guide</a>
      {!compact && <a className="underline" href={catalog.data.cms}>CMS medical bill rights</a>}
      {!compact && <a className="underline" href={catalog.data.stateDirectory}>State insurance departments</a>}
    </div>
    {!compact && <p className="text-muted">{catalog.data.datasetNote}</p>}
    <p role="status" className="text-muted">{catalog.source}</p>
    <button type="button" className="cursor-pointer underline" disabled={checking} onClick={() => void check()}>
      {checking ? "Checking…" : "Check public filing links in Firestore"}
    </button>
  </div>;
}
