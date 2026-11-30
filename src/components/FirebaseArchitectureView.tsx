"use client";

import { useEffect, useState } from "react";
import { initializeMarrowFirebase, type FirebaseClientStatus } from "@/lib/firebase/client";
import { countSavedReviews, resetVaultSession, watchVaultSession } from "@/lib/firebase/vault";
import { DatasetRelease } from "./DatasetRelease";
import { SessionTimings } from "./SessionTimings";
import { VerifiedPortals } from "./VerifiedPortals";

const tools = [
  ["Hosting", "Serves the static app, OCR files, and public datasets.", "The original upload is read by the browser."],
  ["AI Logic", "ONLY_ON_DEVICE reads the bill. PREFER_ON_DEVICE explains findings with optional fallback. ONLY_IN_CLOUD suggests wording.", "Cloud routes receive a validated, consented summary. The rules engine does the math."],
  ["App Check", "Uses reCAPTCHA Enterprise and limited-use tokens for AI Logic.", "Verifies app requests. The app never displays token values."],
  ["Remote Config", "Controls the benchmark threshold, cloud availability, model, and banner.", "Reads app-wide settings without attaching bill details."],
  ["Firestore", "Serves verified public references and stores optional checklists.", "Owner-only checklists contain a fixed set of fields."],
  ["Authentication", "Creates an anonymous session when a checklist is saved.", "The current browser keeps access to the checklist."],
  ["Performance Monitoring", "Measures six processing paths and can send duration traces.", "Custom traces carry no bill fields or checklist IDs."],
] as const;

export function FirebaseArchitectureView() {
  const [firebase, setFirebase] = useState<FirebaseClientStatus | null>(null);
  const [token, setToken] = useState("Waiting for Firebase");
  const [uid, setUid] = useState<string | null>(null);
  const [count, setCount] = useState<number | null>(null);
  const [action, setAction] = useState("");
  const [selected, setSelected] = useState(0);

  useEffect(() => {
    let active = true;
    let unsubscribe: (() => void) | undefined;
    let request = 0;
    void initializeMarrowFirebase().then((status) => {
      if (!active) return;
      setFirebase(status);
      setToken(status.appCheckActive ? "Checking token" : "Unconfigured");
      if (status.appCheckTokenReady) void status.appCheckTokenReady().then((ready) => {
        if (active) setToken(ready ? "Token acquired" : "Token unavailable");
      });
      if (status.app) {
        const app = status.app;
        unsubscribe = watchVaultSession(app, (current) => {
          const id = ++request;
          setUid(current);
          setCount(current ? null : 0);
          if (current) void countSavedReviews(app).then((total) => {
            if (active && request === id) setCount(total);
          }).catch(() => {});
        });
      }
    }).catch(() => { if (active) setAction("Firebase runtime unavailable."); });
    return () => { active = false; unsubscribe?.(); };
  }, []);

  async function reset() {
    if (!firebase?.app || !window.confirm("Sign out of this anonymous session? This browser will lose access to its saved checklists.")) return;
    try { await resetVaultSession(firebase.app); setAction("Anonymous session ended."); }
    catch { setAction("Sign-out failed. Try again when connected."); }
  }

  return <>
    <section className="space-y-4 border-y border-rule py-6" aria-labelledby="runtime">
      <h2 id="runtime" className="marrow-heading text-3xl">Firebase runtime</h2>
      <dl className="grid gap-4 text-sm sm:grid-cols-2">
        <div><dt className="font-semibold">App Check</dt><dd>{token} · {firebase?.appCheckMode ?? "Checking"} · {firebase?.appCheckActive ? "Limited-use tokens requested for AI Logic" : "Cloud requests disabled"}</dd></div>
        <div><dt className="font-semibold">Anonymous Auth</dt><dd className="wrap-anywhere">{uid ?? "No anonymous session. Save a checklist to start one."}</dd>
          {uid && <button type="button" className="cursor-pointer underline" onClick={() => void reset()}>Sign out of this session</button>}</div>
        <div><dt className="font-semibold">Remote Config</dt><dd className="text-muted">{firebase?.remoteConfigLoaded ? "Remote values active" : "Local defaults"}</dd>
          <dd className="wrap-anywhere">cms_overcharge_multiplier · {firebase?.cmsOverchargeMultiplier ?? 3}×</dd>
          <dd className="wrap-anywhere">cloud_help_enabled · {firebase?.cloudHelpEnabled ? "On" : "Off"}</dd>
          <dd className="wrap-anywhere">cloud_model_name · {firebase?.cloudModelName ?? "Loading"}</dd>
          <dd className="wrap-anywhere">site_notice_banner · {firebase?.siteNoticeBanner || "None"}</dd></div>
        <div><dt className="font-semibold">Cloud Firestore</dt><dd>Saved checklists · {count ?? "Unavailable"}</dd></div>
      </dl>
      {action && <p role="status" className="text-sm">{action}</p>}
      <DatasetRelease />
      <VerifiedPortals />
      <div><h3 className="font-semibold">Processing times in this browser session</h3><SessionTimings /></div>
    </section>
    <figure aria-labelledby="flow">
      <figcaption id="flow" className="marrow-heading text-3xl">Follow the data</figcaption>
      <ol className="mt-4 grid gap-3 sm:grid-cols-4">
        {([
          ["Open Marrow", [0, 3]],
          ["Review your bill", [1, 6]],
          ["Ask for online help", [2]],
          ["Save your checklist", [5, 4]],
        ] as const).map(([stage, productIndexes], index) => (
          <li key={stage} className="relative space-y-2 border border-rule bg-sheet p-3">
            <p className="text-sm font-semibold">{stage}</p>
            {productIndexes.map((item) => <button key={item} type="button" aria-pressed={selected === item}
              onClick={() => setSelected(item)} className={`block min-h-9 cursor-pointer text-left text-sm ${selected === item ? "font-semibold text-brand underline" : "text-action"}`}>{tools[item][0]}</button>)}
            {index < 3 && <span aria-hidden="true" className="absolute -bottom-4 left-4 z-10 text-action sm:-right-3 sm:bottom-auto sm:left-auto sm:top-2">
              <span className="sm:hidden">↓</span><span className="hidden sm:inline">→</span>
            </span>}
          </li>
        ))}
      </ol>
      <div className="mt-3 border-l-2 border-brand bg-sheet p-4" aria-live="polite">
        <p className="font-semibold">{tools[selected][0]}</p><p>{tools[selected][1]}</p><p className="mt-1 text-sm text-muted">{tools[selected][2]}</p>
      </div>
    </figure>
    <section aria-labelledby="responsibilities">
      <h2 id="responsibilities" className="marrow-heading text-3xl">Service responsibilities</h2>
      <table className="mt-3 w-full table-fixed text-left text-sm">
        <thead className="border-b border-rule"><tr><th className="w-1/4 py-2">Service</th><th className="py-2">Role</th><th className="py-2">Privacy boundary</th></tr></thead>
        <tbody className="divide-y divide-rule">{tools.map(([name, role, scope]) => <tr key={name}>
          <th scope="row" className="py-3 pr-2 align-top wrap-anywhere">{name}</th><td className="py-3 pr-2 align-top wrap-anywhere">{role}</td><td className="py-3 align-top wrap-anywhere">{scope}</td>
        </tr>)}</tbody>
      </table>
    </section>
  </>;
}
