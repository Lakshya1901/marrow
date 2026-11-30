"use client";

import { ChevronDown } from "lucide-react";
import { useEffect, useState } from "react";
import { initializeMarrowFirebase, type FirebaseClientStatus } from "@/lib/firebase/client";
import { ROUTE_LAB_PAYLOAD, ROUTE_LAB_PROMPT, routeLabModes, runRouteLab, utf8Bytes, type RouteLabMode, type RouteLabResult, type RouteLabRoute } from "@/lib/firebase/route-lab";

const routeLabels: Record<RouteLabRoute, string> = { on_device: "On device", in_cloud: "In cloud", unknown: "Not reported" };

function unavailableReason(status: FirebaseClientStatus | null) {
  if (!status) return null;
  if (!status.configured || !status.ai) return "Firebase is not configured in this build, so there is no AI Logic client to call. The review still works: the rules engine and local parser need no Firebase.";
  if (!status.appCheckActive) return "App Check is not active in this build. Cloud routes require it, so the lab is off. Nothing is sent.";
  return null;
}

export function RouteLab() {
  const [status, setStatus] = useState<FirebaseClientStatus | null>(null);
  const [simulate, setSimulate] = useState(false);
  const [running, setRunning] = useState<RouteLabMode | null>(null);
  const [results, setResults] = useState<Partial<Record<RouteLabMode, RouteLabResult>>>({});

  useEffect(() => {
    let active = true;
    void initializeMarrowFirebase().then((next) => { if (active) setStatus(next); });
    return () => { active = false; };
  }, []);

  const reason = unavailableReason(status);
  const cloudOff = status !== null && !status.cloudHelpEnabled;

  async function run(mode: RouteLabMode) {
    if (!status?.ai) return;
    setRunning(mode);
    try {
      const result = await runRouteLab(status.ai, mode, { cloudModel: status.cloudModelName, simulateNoNano: simulate });
      setResults((current) => ({ ...current, [mode]: result }));
    } finally {
      setRunning(null);
    }
  }

  return <div className="space-y-4">
    <p className="max-w-[65ch] leading-relaxed text-muted">Send one fixed, fictional, de-identified payload through each hybrid mode. Each card shows the route the SDK reports, not the route we expect. Cloud routes run only when you press a button.</p>
    <details className="group border border-rule bg-sheet px-3 text-sm">
      <summary className="flex min-h-11 cursor-pointer items-center gap-2 font-medium text-action">
        <ChevronDown aria-hidden="true" className="size-4 transition-transform group-open:rotate-180" />Payload sent in this lab ({utf8Bytes(ROUTE_LAB_PROMPT)} bytes with the prompt)
      </summary>
      <pre className="mb-3 overflow-x-auto whitespace-pre-wrap break-words text-xs">{ROUTE_LAB_PAYLOAD}</pre>
    </details>
    {reason && <p role="status" className="border-l-2 border-brand bg-sheet p-4 text-sm leading-relaxed">{reason}</p>}
    {!reason && cloudOff && <p role="status" className="border-l-2 border-brand bg-sheet p-4 text-sm leading-relaxed">Remote Config has turned cloud help off. Only the on-device mode can run.</p>}
    {!reason && <label className="flex min-h-11 items-start gap-3 text-sm">
      <input type="checkbox" checked={simulate} onChange={(event) => setSimulate(event.target.checked)} className="mt-1 size-5 shrink-0 accent-[var(--color-brand)]" />
      <span><span className="font-medium">Simulate no Nano.</span> This is a simulation. It skips the on-device attempt and runs PREFER_ON_DEVICE as cloud-only, so you can see the fallback in Safari or Firefox.</span>
    </label>}
    <ul className="grid gap-4 lg:grid-cols-3">
      {routeLabModes.map(({ mode, label, description, usesCloud }) => {
        const result = results[mode];
        const blocked = Boolean(reason) || (usesCloud && cloudOff);
        return <li key={mode} className="flex flex-col gap-3 border border-rule border-t-2 border-t-brand bg-sheet p-4">
          <div>
            <h3 className="break-words font-mono text-sm font-semibold">{label}</h3>
            <p className="mt-1 text-sm text-muted">{description}</p>
          </div>
          {!reason && <button type="button" disabled={blocked || running !== null} onClick={() => void run(mode)}
            className="inline-flex min-h-11 cursor-pointer items-center justify-center bg-brand px-4 text-sm font-medium text-paper hover:bg-brand-hover disabled:cursor-not-allowed disabled:opacity-50">
            {running === mode ? "Running…" : usesCloud ? `Run ${label} (may use cloud)` : `Run ${label}`}
          </button>}
          <div role="status" aria-live="polite" className="text-sm">
            {result && <>
              <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1">
                <dt className="text-muted">Route reported</dt><dd className="font-semibold">{result.route ? routeLabels[result.route] : "No call made"}{result.simulated ? " (simulated: Nano skipped)" : ""}</dd>
                <dt className="text-muted">Model</dt><dd className="break-words">{result.model}</dd>
                <dt className="text-muted">Bytes sent</dt><dd className="tabular-nums">{result.bytesSent}</dd>
                <dt className="text-muted">Duration</dt><dd className="tabular-nums">{result.durationMs ? `${result.durationMs} ms` : "None"}</dd>
              </dl>
              <p className="mt-2 break-words leading-relaxed">{result.text}</p>
            </>}
          </div>
        </li>;
      })}
    </ul>
  </div>;
}
