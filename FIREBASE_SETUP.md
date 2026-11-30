# Set up Firebase for Marrow

One Firebase project, one registered web app. The live demo runs on the free Spark plan with Firebase Hosting. Use synthetic bills for every check.

## 1. Register a web app

1. In the Firebase console, create or pick a project. Google Analytics is optional.
2. Under Project overview, choose Add app, pick Web and register `Marrow Web`.
3. Copy the web config into `.env.local`:

   ```sh
   cp .env.example .env.local
   ```

   | Firebase field | Variable |
   | --- | --- |
   | `apiKey` | `NEXT_PUBLIC_FIREBASE_API_KEY` |
   | `authDomain` | `NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN` |
   | `projectId` | `NEXT_PUBLIC_FIREBASE_PROJECT_ID` |
   | `storageBucket` | `NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET` |
   | `messagingSenderId` | `NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID` |
   | `appId` | `NEXT_PUBLIC_FIREBASE_APP_ID` |

   The app needs at least `apiKey`, `projectId` and `appId`. Keep service-account keys and App Check debug tokens out of Git.

## 2. Enable AI Logic

In Firebase AI Logic, start setup and choose the Gemini Developer API (Marrow uses `GoogleAIBackend`). Or from the CLI:

```sh
npx -y firebase-tools@latest login
npx -y firebase-tools@latest init ailogic --project <project-id>
```

Docs: [hybrid inference on the web](https://firebase.google.com/docs/ai-logic/hybrid/web/get-started).

## 3. App Check

1. Create a score-based reCAPTCHA Enterprise key for the web app. Register it under App Check, then Apps. Set `NEXT_PUBLIC_RECAPTCHA_ENTERPRISE_SITE_KEY`.
2. Add the hosting domains to the key (for this project, `usemarrow.web.app` and `usemarrow.firebaseapp.com`).
3. For local development, set `NEXT_PUBLIC_FIREBASE_APPCHECK_DEBUG_TOKEN=true`, run `npm run dev`, copy the debug token from the browser console and register it under App Check, Apps, Manage debug tokens. Build the public release without this variable.
4. Open `/firebase-logic` and confirm App Check reports that a token was acquired.

Docs: [debug provider](https://firebase.google.com/docs/app-check/web/debug-provider), [reCAPTCHA Enterprise provider](https://firebase.google.com/docs/app-check/web/recaptcha-enterprise-provider).

## 4. Anonymous Auth

Enable it under Build, Authentication, Sign-in method, Anonymous. `firebase.json` also declares the provider, so this works too:

```sh
firebase deploy --only auth --project <project-id>
```

## 5. Firestore rules and seed

Marrow uses the default Firestore database. The rules in `firestore.rules` allow:

- Reads of two named public documents, `publicCatalog/datasetRelease` and `publicCatalog/verifiedPortals`, with a fixed set of fields. Writes are denied.
- Owner-only checklists under `users/{uid}/savedReviews`, for anonymous users, with a fixed set of fields.

Deploy the rules:

```sh
firebase deploy --only firestore:rules --project <project-id>
```

Seed the two public documents from `src/data/dataset-release.json` and `src/data/verified-portals.json`. The script uses `firebase-admin`, which is not a dependency of this repo, and a service-account key.

```sh
export GOOGLE_APPLICATION_CREDENTIALS=/path/to/service-account.json
npx -p firebase-admin node scripts/seed-firestore.mjs --project <project-id>
```

Add `--dry-run` to validate the documents without writing. Alternatively, run `npm i -g firebase-admin` once and then `node scripts/seed-firestore.mjs`. The script only writes the keys that the rules allow, because the rules reject reads of documents with extra keys. Never commit the key file.

## 6. Remote Config

Create these parameters under Run, Remote Config, then publish.

| Parameter | Type | Default | Effect |
| --- | --- | --- | --- |
| `cms_overcharge_multiplier` | Number | `3.0` | Price threshold for the "price above published rate" rule. Must be greater than 1. |
| `cloud_help_enabled` | Boolean | `true` | Cloud kill switch. Only applies when App Check is active. It cannot grant consent. |
| `cloud_model_name` | String | `gemini-3.5-flash-lite` | Cloud model. Checked against an allowlist in code. |
| `site_notice_banner` | String | empty | Public notice, up to 180 characters. |

Without a published template, the app uses its local defaults. The `/firebase-logic` page shows the active values.

## 7. Performance Monitoring

Nothing to configure beyond enabling it. Run the review, the OCR path and the AI routes, then open Run, Performance, Custom traces. Marrow records durations only and adds no bill attributes. Aggregation in the console can lag.

## 8. Verify

| Check | How |
| --- | --- |
| Gemini Nano | Chrome desktop. Open `/firebase-logic` and prepare the on-device model if offered. |
| On-device explanation | "Explain with Firebase AI", then "Explain on this device". The result badge says on device. |
| Cloud fallback | In a browser without Nano, or the Route lab with "Simulate no Nano", preview the payload, allow fallback and run. The badge says cloud. |
| Cloud wording | Under "Take the next step", choose "Suggest wording online". |
| Checklist | Save a checklist, change its status, delete it. A second browser sees only its own. |
| Offline | Load the app, turn Wi-Fi off, run an example. |

## 9. Deploy

```sh
npm run build:static
firebase deploy --only hosting,firestore:rules --project <project-id>
```

`firebase.json` serves the `out` folder on the `usemarrow` hosting site. To show the demo video link, set `NEXT_PUBLIC_DEMO_VIDEO_URL` before building.

## Optional: App Hosting

App Hosting needs the Blaze plan. Create a backend, connect the GitHub repository, set the `NEXT_PUBLIC_*` values with build availability, add the backend hostname to the reCAPTCHA key and roll out. See the [App Hosting guide](https://firebase.google.com/docs/app-hosting/get-started).
