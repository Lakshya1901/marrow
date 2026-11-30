# Marrow

Stop overpaying medical bills, without your bill ever leaving your device.

Marrow checks a medical bill for billing errors in your browser. Then it uses Firebase AI Logic hybrid inference to explain each finding and draft an appeal letter.

[![Live demo](https://img.shields.io/badge/Live%20demo-usemarrow.web.app-0b7285)](https://usemarrow.web.app)
[![CI](https://github.com/Lakshya1901/marrow/actions/workflows/ci.yml/badge.svg)](https://github.com/Lakshya1901/marrow/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)](LICENSE)
[![Built with Firebase AI Logic](https://img.shields.io/badge/Built%20with-Firebase%20AI%20Logic-FFCA28?logo=firebase&logoColor=black)](https://firebase.google.com/docs/ai-logic)
[![Demo video](https://img.shields.io/badge/Demo%20video-watch-red?logo=youtube)](https://youtu.be/AXqStVTk2ng)

## Judge in 30 seconds

1. Watch the [2:54 demo video](https://youtu.be/AXqStVTk2ng).
2. Open the example: go to [usemarrow.web.app](https://usemarrow.web.app) and choose "Try an example".
3. Try the [sample bills](https://usemarrow.web.app/samples): nine fictional bills, each with a known expected result.
4. Read the [Firebase logic page](https://usemarrow.web.app/firebase-logic): what Firebase changed, the judges table and architecture diagrams.

<!-- TEAM: add a screenshot of a finished review at docs/media/review.png, then show it here with:
![A Marrow review](docs/media/review.png) -->

## The idea

- Route by sensitivity. The raw bill is read on the device (`ONLY_ON_DEVICE`). Explanations try the device first (`PREFER_ON_DEVICE`). Letter wording runs in the cloud (`ONLY_IN_CLOUD`) from de-identified findings only.
- AI explains, rules calculate. A TypeScript rules engine finds the errors and sets every amount. The model never produces a number.
- Consent with a preview. Before anything goes to the cloud, the patient sees the exact payload and chooses whether to send it.

## What Firebase changed

| Problem patients face | How it's handled today | Firebase tool | What Marrow does now | See it live |
| --- | --- | --- | --- | --- |
| Bills hold sensitive health and identity data | Chatbots and advocacy services need the full bill uploaded | AI Logic `ONLY_ON_DEVICE` (Gemini Nano) | Reads the raw bill on the device. Cloud fallback for raw bills is blocked in code. | [Privacy router on every review](https://usemarrow.web.app/) |
| Billing codes are hard to understand | Patients decode CMS guides alone; chatbots can invent amounts | AI Logic `PREFER_ON_DEVICE` | Plain-English explanation of each flagged charge on Gemini Nano first; cloud Gemini only with consent and de-identified data. Amounts come from the rules engine. | [Explanations next to each flagged charge](https://usemarrow.web.app/) |
| Writing an appeal is hard | Templates or paid advocates | AI Logic `ONLY_IN_CLOUD` | Suggests letter wording from de-identified findings; the patient edits before downloading | ["Suggest wording online"](https://usemarrow.web.app/) |
| A public AI endpoint can be abused | A backend proxy holding an API key | App Check (reCAPTCHA Enterprise, limited-use tokens) | No server to run; only the real app can call the model | [App Check setup in client.ts](https://github.com/Lakshya1901/marrow/blob/main/src/lib/firebase/client.ts) |
| Model or threshold changes need a redeploy | Ship a new build | Remote Config | Switch the model, price threshold, cloud kill switch and notice live | [Remote Config keys in client.ts](https://github.com/Lakshya1901/marrow/blob/main/src/lib/firebase/client.ts) |
| Tracking a dispute needs an account | Sign-ups or spreadsheets | Anonymous Auth + Firestore owner-only rules | A de-identified checklist from "Reviewing" to "Resolved", with no sign-up | [Owner-only firestore.rules](https://github.com/Lakshya1901/marrow/blob/main/firestore.rules) |
| Reference data goes stale | Static PDFs and lists | Firestore public catalog | Dated, sourced releases of rates and filing links, read-only by rules | [Catalog reader in catalog.ts](https://github.com/Lakshya1901/marrow/blob/main/src/lib/firebase/catalog.ts) |
| On-device AI must stay fast | Hard to measure | Performance Monitoring | Duration-only traces for each on-device and cloud path | [Timings under How we checked](https://usemarrow.web.app/) |
| Patients are often offline in clinics | Online-only tools | Hosting + service worker | The full review works offline | [Offline banner on the review page](https://usemarrow.web.app/) |

The full methodology is in [docs/methodology.md](docs/methodology.md).

## Architecture

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="public/diagrams/system-architecture-dark.svg">
  <img alt="System architecture: the device, Firebase services and the optional cloud model" src="public/diagrams/system-architecture-light.svg">
</picture>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="public/diagrams/sensitivity-routing-dark.svg">
  <img alt="Sensitivity routing: which data goes to which inference mode" src="public/diagrams/sensitivity-routing-light.svg">
</picture>

## Hybrid inference in code

Excerpt from [`src/lib/ai/hybrid-router.ts`](src/lib/ai/hybrid-router.ts):

```ts
// Raw bill: on device only. Any failure is returned; there is no cloud retry.
const model = getGenerativeModel(ai, {
  mode: InferenceMode.ONLY_ON_DEVICE,
  onDeviceParams: { createOptions: { … } },
});

// Explanations: Gemini Nano first, cloud only if the patient allowed it.
const modes = allowCloud
  ? [InferenceMode.PREFER_ON_DEVICE, InferenceMode.ONLY_IN_CLOUD] as const
  : [InferenceMode.ONLY_ON_DEVICE] as const;

// Letter wording: cloud only, from a validated de-identified payload.
const model = getGenerativeModel(ai, {
  mode: InferenceMode.ONLY_IN_CLOUD,
  inCloudParams: { model: modelName, … },
});

// Every result reports where it actually ran.
const response = await model.generateContent(prompt);
const source = mapSdkInferenceSource(response.response.inferenceSource);
// -> "on_device" | "in_cloud" | "unknown"
```

## Run locally

```sh
npm ci
cp .env.example .env.local   # optional: add Firebase keys
npm run dev
```

Without Firebase keys, the rules engine, samples and PDF packets still work. AI features need a configured project. See [FIREBASE_SETUP.md](FIREBASE_SETUP.md).

| Task | Command |
| --- | --- |
| Unit tests | `npm test` |
| Browser tests (uploads every sample bill) | `npm run e2e` |
| Lint and types | `npm run lint` and `npm run typecheck` |
| Regenerate the sample bills | `npm run samples` |
| Deploy | `npm run build:static && firebase deploy --only hosting,firestore:rules` |

## Privacy and safety

- The original bill, extracted text and your edits stay in the browser.
- Cloud help is optional and needs consent. The outbound payload holds billing codes, amounts and finding IDs. It holds no names, account numbers, dates or files. Codes and amounts can still reveal details of care, which is why the preview exists.
- Stored in Firebase: a checklist with a fixed set of fields (title, currency, savings estimate, country, rule IDs, line count, status, save time) under an anonymous user. Public catalog documents are read-only.
- AI explains, rules calculate. A flagged charge is a question to ask the provider or plan, not a verdict.
- All sample people, facilities and insurers are fictional.

The five rules, in [`src/lib/audit/engine.ts`](src/lib/audit/engine.ts):

1. Duplicate charge
2. Price above the published CMS rate
3. NCCI unbundling
4. ER level that does not match a low-acuity diagnosis
5. Wrongful denial against coverage terms

## Repo map

```text
src/app/                 Pages: review, /samples, /firebase-logic
src/lib/ai/              Hybrid router (the three inference modes)
src/lib/audit/           Rules engine
src/lib/privacy/         Redaction and outbound payload checks
src/lib/firebase/        Firebase client, Remote Config, App Check
src/data/                Dated, sourced rate and coding datasets
public/samples/          Nine fictional bills and manifest.json
public/diagrams/         Rendered architecture diagrams
docs/                    Methodology
e2e/                     Playwright tests
scripts/                 Sample generator, Firestore seed script
mcp-server/              MCP server
firestore.rules          Owner-only checklists, read-only public catalog
```

## MCP server

`npm run mcp` starts a local MCP server that lets other agents look up the bundled CMS rates, NCCI pairs and remittance codes.

## License

[MIT](LICENSE). Built for the Firebase Hybrid AI hackathon, #BuildHybridAI.
