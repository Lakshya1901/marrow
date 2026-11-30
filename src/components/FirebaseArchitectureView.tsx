"use client";

import { useEffect, useState, useSyncExternalStore, type ReactNode } from "react";
import { checkOnDeviceNanoAvailability, type NanoAvailabilityState } from "@/lib/ai/hybrid-router";
import { initializeMarrowFirebase, type FirebaseClientStatus } from "@/lib/firebase/client";
import { readServerTimings, readTimings, subscribeToTimings } from "@/lib/firebase/perf";
import { countSavedReviews, resetVaultSession, watchVaultSession } from "@/lib/firebase/vault";
import { DatasetRelease } from "./DatasetRelease";
import { SessionTimings } from "./SessionTimings";
import { VerifiedPortals } from "./VerifiedPortals";

type Tone = "active" | "default" | "unavailable";

const tones: Record<Tone, { dot: string; word: string }> = {
  active: { dot: "bg-emerald-700", word: "Active" },
  default: { dot: "bg-stone-500", word: "Local default" },
  unavailable: { dot: "bg-amber-600", word: "Unavailable" },
};

const nanoLabels: Record<NanoAvailabilityState, string> = {
  available: "Gemini Nano is ready in this browser",
  downloadable: "Gemini Nano is available after a one-time download",
  downloading: "Gemini Nano is downloading",
  unavailable: "Gemini Nano is not available in this browser",
  checking: "Checking Gemini Nano",
};

function Service({ id, name, tone, status, role, boundary, children }: {
  id: string; name: string; tone: Tone; status: string; role: string; boundary: string; children?: ReactNode;
}) {
  return <section id={id} aria-labelledby={`${id}-title`} className="scroll-mt-6 space-y-3 border border-rule border-t-2 border-t-brand bg-sheet p-4">
    <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
      <h3 id={`${id}-title`} className="text-lg font-semibold">{name}</h3>
      <p className="inline-flex items-center gap-2 text-sm font-medium">
        <span aria-hidden="true" className={`size-3 shrink-0 rounded-full ${tones[tone].dot}`} />
        <span className="sr-only">{tones[tone].word}: </span>{status}
      </p>
    </div>
    <p className="text-sm leading-relaxed">{role}</p>
    <p className="text-sm leading-relaxed text-muted">{boundary}</p>
    {children}
  </section>;
}

export function FirebaseArchitectureView() {
  const [firebase, setFirebase] = useState<FirebaseClientStatus | null>(null);
  const [token, setToken] = useState<"checking" | "acquired" | "unavailable">("checking");
  const [nano, setNano] = useState<NanoAvailabilityState>("checking");
  const [uid, setUid] = useState<string | null>(null);
  const [count, setCount] = useState<number | null>(null);
  const [action, setAction] = useState("");
  const timings = useSyncExternalStore(subscribeToTimings, readTimings, readServerTimings);

  useEffect(() => {
    let active = true;
    let unsubscribe: (() => void) | undefined;
    let request = 0;
    void checkOnDeviceNanoAvailability().then((state) => { if (active) setNano(state); });
    void initializeMarrowFirebase().then((status) => {
      if (!active) return;
      setFirebase(status);
      if (status.appCheckTokenReady) void status.appCheckTokenReady().then((ready) => {
        if (active) setToken(ready ? "acquired" : "unavailable");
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

  const configured = Boolean(firebase?.configured && firebase.app);
  const measured = Object.values(timings).some((value) => value != null);
  const aiTone: Tone = !firebase || !configured ? "default" : firebase.cloudHelpEnabled ? "active" : "unavailable";
  const appCheckTone: Tone = !firebase?.appCheckActive ? "default" : token === "unavailable" ? "unavailable" : token === "acquired" ? "active" : "default";

  return <div className="space-y-4">
    <div className="grid gap-4 lg:grid-cols-2">
      <Service id="service-ai-logic" name="AI Logic" tone={aiTone}
        status={!firebase ? "Checking" : !configured ? "Not configured in this build" : firebase.cloudHelpEnabled ? "Cloud routes enabled" : "Cloud routes off, on-device only"}
        role="ONLY_ON_DEVICE reads the bill. PREFER_ON_DEVICE explains findings with optional fallback. ONLY_IN_CLOUD suggests wording."
        boundary="Cloud routes receive a validated, consented summary. The rules engine does the math.">
        <p className="text-sm">{nanoLabels[nano]}.</p>
        <p className="text-sm text-muted wrap-anywhere">Cloud model · {firebase?.cloudModelName ?? "Loading"}</p>
      </Service>
      <Service id="service-app-check" name="App Check" tone={appCheckTone}
        status={!firebase ? "Checking" : !firebase.appCheckActive ? "Not configured in this build" : token === "acquired" ? "Token acquired" : token === "unavailable" ? "Token unavailable" : "Checking token"}
        role="Uses reCAPTCHA Enterprise and limited-use tokens for AI Logic."
        boundary="Verifies app requests. The app never displays token values.">
        <p className="text-sm text-muted">{firebase?.appCheckMode ?? "Checking"} · {firebase?.appCheckActive ? "Limited-use tokens requested for AI Logic" : "Cloud requests disabled"}</p>
      </Service>
      <Service id="service-remote-config" name="Remote Config" tone={firebase?.remoteConfigLoaded ? "active" : "default"}
        status={!firebase ? "Checking" : firebase.remoteConfigLoaded ? "Remote values active" : "Local defaults"}
        role="Controls the benchmark threshold, cloud availability, model, and banner."
        boundary="Reads app-wide settings without attaching bill details.">
        <dl className="space-y-1 text-sm">
          <div className="wrap-anywhere"><dt className="inline font-medium">cms_overcharge_multiplier</dt> · <dd className="inline">{firebase?.cmsOverchargeMultiplier ?? 3}×</dd></div>
          <div className="wrap-anywhere"><dt className="inline font-medium">cloud_help_enabled</dt> · <dd className="inline">{firebase?.cloudHelpEnabled ? "On" : "Off"}</dd></div>
          <div className="wrap-anywhere"><dt className="inline font-medium">cloud_model_name</dt> · <dd className="inline">{firebase?.cloudModelName ?? "Loading"}</dd></div>
          <div className="wrap-anywhere"><dt className="inline font-medium">site_notice_banner</dt> · <dd className="inline">{firebase?.siteNoticeBanner || "None"}</dd></div>
        </dl>
      </Service>
      <Service id="service-auth" name="Anonymous Auth" tone={uid ? "active" : "default"}
        status={uid ? "Anonymous session active" : "No session yet"}
        role="Creates an anonymous session when a checklist is saved. The current browser keeps access to the checklist."
        boundary="Owner-only Firestore rules. A checklist holds a fixed set of fields and no bill text.">
        <p className="text-sm">Saved checklists · {count ?? (configured ? "Save a checklist to start a session" : "Unavailable")}</p>
        {uid && <p className="text-sm text-muted wrap-anywhere">{uid}</p>}
        {uid && <button type="button" className="inline-flex min-h-11 cursor-pointer items-center text-sm text-action underline underline-offset-4" onClick={() => void reset()}>Sign out of this session</button>}
        {action && <p role="status" className="text-sm">{action}</p>}
      </Service>
    </div>
    <Service id="service-firestore" name="Cloud Firestore" tone={configured ? "active" : "default"}
      status={configured ? "Firebase configured" : "Bundled copy shown"}
      role="Serves verified public references and stores optional checklists."
      boundary="Public catalog documents are read-only by rules. Nothing from the bill is stored.">
      <div className="grid gap-4 lg:grid-cols-2">
        <DatasetRelease />
        <VerifiedPortals />
      </div>
    </Service>
    <div className="grid gap-4 lg:grid-cols-2">
      <Service id="service-performance" name="Performance Monitoring" tone={measured ? "active" : "default"}
        status={measured ? "Measured in this session" : "No measurement yet"}
        role="Measures six processing paths and can send duration traces."
        boundary="Custom traces carry no bill fields or checklist IDs.">
        <SessionTimings />
      </Service>
      <Service id="service-hosting" name="Hosting" tone="active" status="Serving this page"
        role="Serves the static app, OCR files, and public datasets."
        boundary="The original upload is read by the browser, never by the host." />
    </div>
  </div>;
}
