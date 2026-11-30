"use client";

import { useEffect, useState } from "react";
import type { FirebaseApp } from "firebase/app";
import { formatBillAmount } from "@/lib/bill-totals";
import { deleteSavedReview, listSavedReviews, resolutionLabels, updateSavedReview, watchVaultSession, type SavedReview } from "@/lib/firebase/vault";
import { ruleLabels } from "@/lib/rule-labels";

export function SaveReviewChecklist({ app, checklist, savedId, onSave }: {
  app: FirebaseApp | null;
  checklist: Omit<SavedReview, "updatedAtMs">;
  savedId: string | null;
  onSave: () => Promise<string>;
}) {
  const [working, setWorking] = useState<"idle" | "saving" | "error">("idle");
  const state = savedId ? "saved" : working;
  async function save() {
    if (!app) return;
    setWorking("saving");
    try {
      await onSave();
      setWorking("idle");
    } catch {
      setWorking("error");
    }
  }
  return <details className="mt-6 border-t border-rule pt-4 text-sm">
    <summary className="cursor-pointer font-medium">Save de-identified checklist</summary>
    <p className="mt-2 max-w-[62ch] text-muted">Firebase saves this checklist in an anonymous session tied to this browser. Keep using this browser to find it again.</p>
    <dl className="my-3 grid gap-2 text-muted sm:grid-cols-2">
      <div><dt>Title</dt><dd>{checklist.title}</dd></div>
      <div><dt>Country and currency</dt><dd>{checklist.countryCode ?? "Unknown"} · {checklist.currency}</dd></div>
      <div><dt>Potential savings</dt><dd>{checklist.potentialSavingsMinor == null ? "Unavailable" : formatBillAmount(checklist.potentialSavingsMinor, checklist.currency)}</dd></div>
      <div><dt>Line count</dt><dd>{checklist.lineCount}</dd></div>
      <div className="min-w-0"><dt>Findings</dt><dd className="wrap-anywhere">{checklist.ruleIds.map((id) => ruleLabels[id]).join(", ") || "None"}</dd></div>
      <div><dt>Status</dt><dd>{resolutionLabels[checklist.resolutionStatus]}</dd></div>
    </dl>
    <button type="button" className="min-h-11 cursor-pointer border border-rule px-3 font-medium disabled:opacity-60"
      disabled={!app || state === "saving" || state === "saved"} onClick={() => void save()}>Save de-identified checklist to Firebase</button>
    <p role="status" className="mt-2 text-muted">{!app ? "Firebase saving is unavailable in this session." :
      state === "saving" ? "Saving…" : state === "saved" ? "Saved. Find it under Saved bill check-ins on the home page." :
      state === "error" ? "Saving is unavailable. You can still download your packet below." : ""}</p>
  </details>;
}

export function SavedBillCheckIns({ app }: { app: FirebaseApp }) {
  const [entries, setEntries] = useState<Awaited<ReturnType<typeof listSavedReviews>>>([]);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");

  useEffect(() => {
    let active = true;
    let generation = 0;
    const unsubscribe = watchVaultSession(app, (uid) => {
      const request = ++generation;
      setEntries([]);
      if (uid) void listSavedReviews(app).then((result) => {
        if (active && generation === request) setEntries(result);
      }).catch(() => { if (active && generation === request) setNotice("Saved check-ins are unavailable."); });
    });
    return () => { active = false; unsubscribe(); };
  }, [app]);

  async function change(operation: () => Promise<void>) {
    setBusy(true);
    setNotice("");
    try {
      await operation();
      setEntries(await listSavedReviews(app));
    } catch {
      setNotice("The change could not be saved. Try again when connected.");
    } finally {
      setBusy(false);
    }
  }

  if (!entries.length && !notice) return null;
  return <section className="mt-7 border-t border-rule pt-4">
    <h2 className="marrow-heading text-2xl">Saved bill check-ins</h2>
    <ul className="divide-y divide-rule">
      {entries.map((entry) => <li key={entry.id} className="flex flex-wrap items-center gap-3 py-3 text-sm">
        <span>{entry.title} · {entry.lineCount} lines · {new Date(entry.updatedAtMs).toLocaleDateString()}</span>
        <select aria-label="Checklist status" className="marrow-select" disabled={busy} value={entry.resolutionStatus}
          onChange={(event) => { const value = event.target.value as SavedReview["resolutionStatus"]; void change(() => updateSavedReview(app, entry.id, value)); }}>
          {Object.entries(resolutionLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select>
        <button className="min-h-11 cursor-pointer underline" type="button" disabled={busy}
          onClick={() => void change(() => deleteSavedReview(app, entry.id))}>Delete checklist</button>
      </li>)}
    </ul>
    <p role="status" className="text-sm text-muted">{notice}</p>
  </section>;
}
