"use client";

import { getApp, getApps, initializeApp, type FirebaseApp } from "firebase/app";
import { getAI, GoogleAIBackend, type AI } from "firebase/ai";
import { enablePerformance } from "./perf";
import { allowlistedCloudModel, DEFAULT_CLOUD_MODEL } from "./models";
import { getToken, initializeAppCheck, ReCaptchaEnterpriseProvider } from "firebase/app-check";
import { fetchAndActivate, getRemoteConfig, getValue } from "firebase/remote-config";

export interface FirebaseClientStatus {
  configured: boolean;
  missingKeys: string[];
  appCheckActive: boolean;
  appCheckMode: "recaptcha_enterprise" | "localhost_debug" | "unconfigured";
  remoteConfigLoaded: boolean;
  cloudHelpEnabled: boolean;
  cloudModelName: string;
  siteNoticeBanner: string;
  appCheckTokenReady: (() => Promise<boolean>) | null;
  cmsOverchargeMultiplier: number;
  app: FirebaseApp | null;
  ai: AI | null;
  statusMessage: string;
}

const DEFAULT_MULTIPLIER = (() => {
  const raw = Number.parseFloat(process.env.NEXT_PUBLIC_CMS_OVERCHARGE_MULTIPLIER ?? "3.0");
  return Number.isFinite(raw) && raw > 1 ? raw : 3.0;
})();

let cachedStatus: FirebaseClientStatus | null = null;
let appCheckBootstrapped = false;
let initialization: Promise<FirebaseClientStatus> | undefined;

function getFirebaseConfigStatus(): {
  configured: boolean;
  missingKeys: string[];
  config: Record<string, string>;
} {
  const entries = {
    apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY?.trim() ?? "",
    authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN?.trim() ?? "",
    projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID?.trim() ?? "",
    storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET?.trim() ?? "",
    messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID?.trim() ?? "",
    appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID?.trim() ?? "",
  };

  const requiredEnvNames: Array<[keyof typeof entries, string]> = [
    ["apiKey", "NEXT_PUBLIC_FIREBASE_API_KEY"],
    ["projectId", "NEXT_PUBLIC_FIREBASE_PROJECT_ID"],
    ["appId", "NEXT_PUBLIC_FIREBASE_APP_ID"],
  ];

  const missingKeys = requiredEnvNames
    .filter(([k]) => !entries[k])
    .map(([, envName]) => envName);

  return {
    configured: missingKeys.length === 0,
    missingKeys,
    config: entries,
  };
}

export function initializeMarrowFirebase(): Promise<FirebaseClientStatus> {
  initialization ??= initializeFirebaseClient();
  return initialization;
}

async function initializeFirebaseClient(): Promise<FirebaseClientStatus> {
  if (cachedStatus) return cachedStatus;

  const { configured, missingKeys, config } = getFirebaseConfigStatus();

  if (!configured) {
    cachedStatus = {
      configured: false,
      missingKeys,
      appCheckActive: false,
      appCheckMode: "unconfigured",
      remoteConfigLoaded: false,
      cloudHelpEnabled: false,
      cloudModelName: DEFAULT_CLOUD_MODEL,
      siteNoticeBanner: "",
      appCheckTokenReady: null,
      cmsOverchargeMultiplier: DEFAULT_MULTIPLIER,
      app: null,
      ai: null,
      statusMessage: `Firebase unconfigured (${missingKeys.join(", ")} missing). Deterministic audit, PII shield, sample cases, and local exports remain 100% operational.`,
    };
    return cachedStatus;
  }

  try {
    const app = getApps().length > 0 ? getApp() : initializeApp(config);

    let appCheckTokenReady: FirebaseClientStatus["appCheckTokenReady"] = null;
    let appCheckActive = false;
    let appCheckMode: FirebaseClientStatus["appCheckMode"] = "unconfigured";

    if (typeof window !== "undefined" && !appCheckBootstrapped) {
      const isLocalhost =
        window.location.hostname === "localhost" || window.location.hostname === "127.0.0.1";
      const debugToken = process.env.NEXT_PUBLIC_FIREBASE_APPCHECK_DEBUG_TOKEN?.trim();
      const siteKey = process.env.NEXT_PUBLIC_RECAPTCHA_ENTERPRISE_SITE_KEY?.trim();

      if (isLocalhost && debugToken) {
        (self as unknown as Record<string, unknown>).FIREBASE_APPCHECK_DEBUG_TOKEN =
          debugToken === "true" ? true : debugToken;
        appCheckMode = "localhost_debug";
      }

      if (siteKey) {
        const appCheck = initializeAppCheck(app, {
          provider: new ReCaptchaEnterpriseProvider(siteKey),
          isTokenAutoRefreshEnabled: true,
        });
        appCheckTokenReady = () => getToken(appCheck).then((token) => Boolean(token.token), () => false);
        appCheckActive = true;
        if (appCheckMode === "unconfigured") {
          appCheckMode = "recaptcha_enterprise";
        }
      }
      appCheckBootstrapped = true;
    }

    enablePerformance(app);
    const ai = getAI(app, { backend: new GoogleAIBackend(), useLimitedUseAppCheckTokens: appCheckActive });

    let cmsOverchargeMultiplier = DEFAULT_MULTIPLIER;
    let remoteConfigLoaded = false;
    let cloudHelpEnabled = appCheckActive;
    let cloudModelName = DEFAULT_CLOUD_MODEL;
    let siteNoticeBanner = "";

    if (typeof window !== "undefined") {
      try {
        const rc = getRemoteConfig(app);
        rc.defaultConfig = {
          cms_overcharge_multiplier: DEFAULT_MULTIPLIER,
          cloud_help_enabled: true,
          cloud_model_name: DEFAULT_CLOUD_MODEL,
          site_notice_banner: "",
        };
        rc.settings.minimumFetchIntervalMillis = 300_000;
        rc.settings.fetchTimeoutMillis = 2_500;
        await fetchAndActivate(rc);
        const remoteVal = getValue(rc, "cms_overcharge_multiplier").asNumber();
        if (Number.isFinite(remoteVal) && remoteVal > 1) {
          cmsOverchargeMultiplier = remoteVal;
        }
        cloudHelpEnabled = appCheckActive && getValue(rc, "cloud_help_enabled").asBoolean();
        cloudModelName = allowlistedCloudModel(getValue(rc, "cloud_model_name").asString().trim());
        siteNoticeBanner = getValue(rc, "site_notice_banner").asString().trim().slice(0, 180);
        remoteConfigLoaded = Object.keys(rc.defaultConfig).some((key) => getValue(rc, key).getSource() === "remote");
      } catch {
        // Remote Config is optional; preserve safe deterministic default (3.0)
      }
    }

    cachedStatus = {
      configured: true,
      missingKeys: [],
      appCheckActive,
      appCheckMode,
      remoteConfigLoaded,
      cloudHelpEnabled,
      cloudModelName,
      siteNoticeBanner,
      appCheckTokenReady,
      cmsOverchargeMultiplier,
      app,
      ai,
      statusMessage: appCheckActive
        ? "Firebase AI Logic & App Check active."
        : "Firebase AI Logic initialized (App Check site key not set).",
    };
    return cachedStatus;
  } catch (err) {
    cachedStatus = {
      configured: false,
      missingKeys,
      appCheckActive: false,
      appCheckMode: "unconfigured",
      remoteConfigLoaded: false,
      cloudHelpEnabled: false,
      cloudModelName: DEFAULT_CLOUD_MODEL,
      siteNoticeBanner: "",
      appCheckTokenReady: null,
      cmsOverchargeMultiplier: DEFAULT_MULTIPLIER,
      app: null,
      ai: null,
      statusMessage: `Firebase initialization failed: ${err instanceof Error ? err.message : String(err)}. Deterministic features remain operational.`,
    };
    return cachedStatus;
  }
}
