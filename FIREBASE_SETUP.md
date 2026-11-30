# Set up Firebase for Marrow

Start with one Firebase project and one registered web app. The initial setup uses Firebase AI Logic and App Check. Remote Config is optional for localhost. The hackathon demo uses free Firebase Hosting on Spark.

## 1. Add the Firebase tools to Codex

Install Google's official **Firebase** plugin from Codex **Plugins** and open a fresh chat with `@Firebase`. If the Firebase marketplace needs to be registered, run these commands with the Codex CLI:

```sh
codex plugin marketplace add firebase/agent-skills
codex plugin add firebase@firebase
```

Open **Plugins** after restarting Codex to verify that Firebase is installed. Check the marketplace for updates before using it for a later integration. For an agent without the Firebase plugin, Google documents `npx skills add firebase/agent-skills`. These tools help with setup and deployment. The Marrow app itself uses the Firebase JavaScript SDK already declared in `package.json`. [Firebase agent skills](https://firebase.google.com/docs/ai-assistance/agent-skills)

## 2. Register a Firebase web app

1. Sign in to Firebase Console and select an existing project or create one for Marrow. Google Analytics is optional.
2. In **Project overview → Add app**, choose the web icon and register the app as `Marrow Web`.
3. In **Firebase AI Logic**, start setup and choose **Gemini Developer API**, which matches Marrow's `GoogleAIBackend`. If using the CLI, sign in and provision AI Logic for the selected project from your checkout:

   ```sh
   npx -y firebase-tools@latest login
   npx -y firebase-tools@latest init ailogic --project <project-id>
   ```
4. Open the web app's SDK configuration in **Project settings → Your apps**. In the checkout you will run, copy the environment template.

   ```sh
   cp .env.example .env.local
   ```

5. Fill in the web app values in `.env.local`. The app requires `apiKey`, `projectId`, and `appId`. Copy any other supplied values using the corresponding names below.

   | Firebase web app field | Environment variable |
   | --- | --- |
   | `apiKey` | `NEXT_PUBLIC_FIREBASE_API_KEY` |
   | `authDomain` | `NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN` |
   | `projectId` | `NEXT_PUBLIC_FIREBASE_PROJECT_ID` |
   | `storageBucket` | `NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET` |
   | `messagingSenderId` | `NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID` |
   | `appId` | `NEXT_PUBLIC_FIREBASE_APP_ID` |

The Firebase browser configuration comes from the registered web app. Keep Gemini API keys, service-account credentials and App Check debug tokens out of the client build and Git. [Firebase AI Logic web setup](https://firebase.google.com/docs/ai-logic/hybrid/web/get-started)

## 3. Configure App Check and run locally

1. Create a score-based reCAPTCHA Enterprise key for the web app. Register it in **Firebase Console → App Check → Apps** and set `NEXT_PUBLIC_RECAPTCHA_ENTERPRISE_SITE_KEY` to its site key. Register the production hostname when you know it.
2. In local `.env.local`, set `NEXT_PUBLIC_FIREBASE_APPCHECK_DEBUG_TOKEN=true`. Use the development server on localhost:

   ```sh
   npm ci
   npm run dev
   ```

3. Open [localhost:3000](http://localhost:3000/), start the example, and find the generated App Check debug token in Chrome DevTools. In Firebase Console, use **App Check → Apps → Marrow Web → Manage debug tokens** to register it. Reload the same browser profile.
4. Open **How we checked** and confirm App Check shows the localhost debug status. Use the generated token privately and publish the production build with the debug setting omitted. [App Check debug provider](https://firebase.google.com/docs/app-check/web/debug-provider) · [reCAPTCHA Enterprise provider](https://firebase.google.com/docs/app-check/web/recaptcha-enterprise-provider)

## 4. Verify the initial integration

Use synthetic examples for all checks.

| What to verify | Where to look |
| --- | --- |
| Gemini Nano is ready | In Chrome desktop, open **How we checked** and choose **Prepare private device reader** if available. Check Google's current browser and hardware requirements. |
| On-device explanation | With Nano available, open **Explain with Firebase AI**, choose **Explain on this device**, and confirm **On this device** on the explanation result. |
| Cloud fallback | Open **Explain with Firebase AI** in a browser without Nano. Preview the summary, allow online fallback, choose **Explain with hybrid AI**, and confirm **Online with personal details removed** on the explanation result. |
| Cloud wording | Under **Take the next step**, preview the outgoing fields and choose **Suggest wording online** and verify that it returns a draft. |
| Local fallback | Disable network access after loading the app. Verify the local example, deterministic checks and PDF letter still work. |

For Remote Config, create the numeric parameter `cms_overcharge_multiplier`, set a value greater than 1, and publish it. Check the value under **How we checked** after the client fetches it. Without a remote value, Marrow uses the local threshold, which defaults to 3.0. [Web hybrid inference](https://firebase.google.com/docs/ai-logic/hybrid/web/get-started) · [Web Remote Config](https://firebase.google.com/docs/remote-config/web/get-started)

## 5. Deploy on Firebase Hosting with Spark

1. Add the Firebase Hosting hostname to the App Check reCAPTCHA Enterprise key. For Marrow’s project, use `usemarrow.web.app` and `usemarrow.firebaseapp.com`.
2. Set the public Firebase web configuration and site key in `.env.local`. Build the public release with the debug token variable omitted.
3. Build and deploy the static export to the intended Firebase project.

   ```sh
   npm run build:static
   npx -y firebase-tools@latest deploy --only hosting --project marrow-web-1901
   ```

The static release serves dated benchmark snapshots for the supported countries. It retains browser OCR, the local audit, Firebase AI Logic and PDF export. Test the public URL in a fresh browser with the production App Check provider. [Firebase Hosting quickstart](https://firebase.google.com/docs/hosting/quickstart) · [Firebase AI Logic pricing](https://firebase.google.com/docs/ai-logic/pricing)

## Optional deployment with Firebase App Hosting

1. In Firebase Console, create an **App Hosting** backend. App Hosting requires the Blaze plan. Use a project with billing approved for this deployment.
2. Connect the Marrow GitHub repository and the branch you want to deploy. Use its repository root as the backend root.
3. In the backend's **Settings → Environment**, set the `NEXT_PUBLIC_FIREBASE_*` web app values and `NEXT_PUBLIC_RECAPTCHA_ENTERPRISE_SITE_KEY` with **BUILD** availability. `apphosting.yaml` already supplies the local threshold default.
4. Add the backend's public HTTPS hostname to the production reCAPTCHA Enterprise key. Keep the localhost debug variable out of the backend.
5. Start a rollout. Open the HTTPS URL and repeat the on-device, cloud fallback and wording checks above. Once verified, add the URL to GitHub's **About → Website** and to `README.md`. [App Hosting setup](https://firebase.google.com/docs/app-hosting/get-started) · [Build-time environment settings](https://firebase.google.com/docs/app-hosting/configure)

## Optional Cloud Firestore public catalog

The **How it works** page always includes the dataset used by the checked-out release. The **Check public dataset release** button also looks for the fixed document `publicCatalog/datasetRelease` in the default Cloud Firestore database. If unavailable, the page shows its bundled release metadata.

Use a dedicated project or verify that its existing rules can accommodate this single document before deploying rules. The repository rules allow a direct read of just this document and deny all browser writes. Seed it through the Firebase console with the three string fields from [dataset-release.json](src/data/dataset-release.json). Only publish public release metadata. Bills, statements, claims and users have no Firestore path.

The optional Remote Config boolean `cloud_help_enabled` defaults to true when App Check is configured. Set it to false to disable the two cloud-capable actions. User consent remains required even when the parameter is true.

## Anonymous checklists and public filing links

1. In Firebase Console, open **Build → Authentication → Sign-in method → Anonymous**, enable it, and save. The repository also declares the provider in `firebase.json`, so `firebase deploy --only auth --project marrow-web-1901` can enable it.
2. In **Build → Firestore Database**, use the existing default database. Deploy `firebase deploy --only firestore:rules --project marrow-web-1901`. These rules expose only named, validated public documents and scope checklists to their anonymous owner.
3. In the Firestore **Data** tab, optionally create `publicCatalog/verifiedPortals`. Copy the four string fields from [verified-portals.json](src/data/verified-portals.json). Keep `datasetRelease` with the fields from [dataset-release.json](src/data/dataset-release.json). Visitors can check each catalog from **Firebase logic**. A missing or invalid document leaves the bundled reference in place.
4. Save a fictional checklist from a clean browser, confirm it appears on the homepage, change its status, and delete it. A second independent browser session should see only its own checklists. Signing out of the anonymous account in the runtime panel ends access from that browser.

## Runtime controls

In **Run → Remote Config**, create or confirm these parameters, then publish the template.

| Parameter | Type | Default |
| --- | --- | --- |
| `cms_overcharge_multiplier` | Number | `3.0` |
| `cloud_help_enabled` | Boolean | `true` when App Check is configured |
| `cloud_model_name` | String | `gemini-3.5-flash-lite` |
| `site_notice_banner` | String | Empty |

The model allowlist also accepts `gemini-3.8-flash`. The client falls back to `gemini-3.5-flash-lite` for other values. Use **Firebase logic** to inspect activated values and the App Check token status. Verify the production domain is registered with reCAPTCHA Enterprise and confirm an actual online AI request succeeds in a clean browser.

In **Run → Performance**, open **Custom traces** after running the demo, local OCR, and available AI routes. The browser panel shows observations immediately. Firebase aggregation can take longer. The app records the audit, OCR, Nano availability, on-device extraction, hybrid explanation, and online wording durations. It disables automatic network instrumentation and adds no custom bill attributes.
