# Marrow methodology

Working methodology for how Marrow uses Firebase. It mirrors the [Firebase logic page](https://usemarrow.web.app/firebase-logic), where you can also run the Route lab and see live Firebase status.

## Summary

- The original bill is read on the device.
- A rules engine finds billing errors and sets every amount.
- AI explains findings and drafts wording. It never produces a number.
- Cloud inference is optional, needs consent and receives only de-identified findings.
- Firebase supplies the hybrid inference, abuse protection, live configuration, reference data, an anonymous checklist and timing.

## Master table

| Problem patients face | How it's handled today | Firebase tool | What Marrow does now | See it live |
| --- | --- | --- | --- | --- |
| Bills hold sensitive health and identity data | Chatbots and advocacy services need the full bill uploaded | AI Logic `ONLY_ON_DEVICE` (Gemini Nano) | Reads the raw bill on the device. Cloud fallback for raw bills is blocked in code. | Privacy router on every review |
| Billing codes are hard to understand | Patients decode CMS guides alone; chatbots can invent amounts | AI Logic `PREFER_ON_DEVICE` | Plain-English explanation of each flagged charge on Gemini Nano first; cloud Gemini only with consent and de-identified data. Amounts come from the rules engine. | Explanations next to each flagged charge |
| Writing an appeal is hard | Templates or paid advocates | AI Logic `ONLY_IN_CLOUD` | Suggests letter wording from de-identified findings; the patient edits before downloading | "Suggest wording online" |
| A public AI endpoint can be abused | A backend proxy holding an API key | App Check (reCAPTCHA Enterprise, limited-use tokens) | No server to run; only the real app can call the model | App Check status on the Firebase logic page |
| Model or threshold changes need a redeploy | Ship a new build | Remote Config | Switch the model, price threshold, cloud kill switch and notice live | Remote Config values on the Firebase logic page |
| Tracking a dispute needs an account | Sign-ups or spreadsheets | Anonymous Auth + Firestore owner-only rules | A de-identified checklist from "Reviewing" to "Resolved", with no sign-up | Checklist count on the Firebase logic page |
| Reference data goes stale | Static PDFs and lists | Firestore public catalog | Dated, sourced releases of rates and filing links, read-only by rules | Dataset release on the Firebase logic page |
| On-device AI must stay fast | Hard to measure | Performance Monitoring | Duration-only traces for each on-device and cloud path | Timings on the Firebase logic page |
| Patients are often offline in clinics | Online-only tools | Hosting + service worker | The full review works offline | Offline banner on the review page |

## What judges can check

| Question | Where to look |
| --- | --- |
| Does it use all three inference modes? | `src/lib/ai/hybrid-router.ts`, and the Route lab on the Firebase logic page |
| Can I see where each step ran? | The privacy router panel on every review: on device, cloud or rules engine, with bytes sent and duration |
| What if Gemini Nano is missing? | Use the Route lab with "Simulate no Nano". Explanations fall back to cloud only after consent. |
| Can a raw bill reach the cloud? | No. Raw extraction is `ONLY_ON_DEVICE` and failures are returned, never retried in the cloud. |
| Are the results real? | Nine sample bills have expected results checked by unit tests and Playwright uploads. |
| Does it work offline? | Yes. A service worker lets the review run with Wi-Fi off. |

## What is new here

- Routing by data sensitivity, not by feature. Each step gets the weakest-exposure mode that can do the job.
- Every result shows its real source, read from `response.inferenceSource`, not assumed.
- Numbers are stripped from AI text. Amounts always come from the rules engine.
- The privacy story runs without a backend. There is no proxy and no stored API key.

## How routing works

| Step | Mode | Data it sees | If it fails |
| --- | --- | --- | --- |
| Read the raw bill | `ONLY_ON_DEVICE` | The original bill | Returns an error. Local parsers and OCR still work. No cloud retry. |
| Explain a flagged charge | `PREFER_ON_DEVICE`, then `ONLY_IN_CLOUD` if the patient allowed it | De-identified findings | The rules findings still show without explanations. |
| Suggest letter wording | `ONLY_IN_CLOUD` | De-identified findings and optional coverage terms | A local letter template remains downloadable. |

Before any cloud call, the app validates the payload against a redaction schema and shows it to the patient. Remote Config can switch cloud help off for everyone. It cannot switch consent on.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="../public/diagrams/sensitivity-routing-dark.svg">
  <img alt="Sensitivity routing" src="../public/diagrams/sensitivity-routing-light.svg">
</picture>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="../public/diagrams/review-sequence-dark.svg">
  <img alt="Review sequence" src="../public/diagrams/review-sequence-light.svg">
</picture>

## Firebase services and boundaries

| Service | What it does | Boundary |
| --- | --- | --- |
| Hosting | Serves the static app, OCR assets, sample bills and bundled data. A service worker enables offline use. | Upload processing is local. |
| AI Logic | The three inference modes above. | The rules engine calculates amounts. |
| App Check | reCAPTCHA Enterprise with limited-use tokens on AI Logic calls. | Replay protection also depends on enforcement in the Firebase console. |
| Remote Config | `cms_overcharge_multiplier`, `cloud_help_enabled`, `cloud_model_name`, `site_notice_banner`. | The model name is checked against an allowlist. The switch cannot grant consent. |
| Firestore | Public catalog documents and owner-only checklists. | Fixed field schema enforced by `firestore.rules`. Public documents are read-only. |
| Anonymous Auth | A browser session that owns the checklist. | Clearing browser data can end access to that session. |
| Performance Monitoring | Duration-only custom traces for each path. | The SDK may collect default metadata such as browser and URL. |

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="../public/diagrams/system-architecture-dark.svg">
  <img alt="System architecture" src="../public/diagrams/system-architecture-light.svg">
</picture>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="../public/diagrams/data-boundary-dark.svg">
  <img alt="Data boundary: what stays on the device and what can leave" src="../public/diagrams/data-boundary-light.svg">
</picture>

What can leave the device, only after consent: billing codes, line numbers, diagnosis codes, adjustment codes, billed amounts in minor units, units, finding IDs and optional coverage terms. Names, account numbers, facility details, dates and original files are excluded. Codes and amounts can still reveal details of care, so the patient sees the payload first.

What is stored: a checklist with the fields title, currency, potential savings, country, rule IDs, line count, status and save time, under an anonymous user. Nothing else.

## Datasets

| Dataset | Source | Use |
| --- | --- | --- |
| [CMS Physician Fee Schedule](../src/data/cms-mpfs.json) | CMS, release `RVU26D` | Published rate for each procedure code |
| [Clinical Laboratory Fee Schedule](../src/data/cms-clfs.json) | CMS | Published rate for lab codes |
| [NCCI code pairs](../src/data/ncci-pairs.json) | CMS coding edits | Detect unbundled codes |
| [CARC and RARC codes](../src/data/carc-rarc.json) | X12 remittance code lists | Explain adjustments and denials |
| [International schedules](../src/data/verified-intl-schedules.json) | Selected public benchmarks | Rate checks outside the US |
| [Verified portals](../src/data/verified-portals.json) | Official filing and appeal pages | Links for the next step |
| [Sample policies](../src/data/sample-policies.json) | Fictional | Coverage terms for the denial rule |

Each rate file stores its source URL, release ID, currency and service setting. Published rates vary by date, setting and place. A public rate frames a question. It is not what your insurer owes.

## The five rules

Implemented in `src/lib/audit/engine.ts`.

1. Duplicate charge. The same service appears more than once on one date without a repeat-procedure modifier.
2. Price above the published CMS rate. Billed amount above the benchmark multiplier (default 3.0, set by Remote Config).
3. NCCI unbundling. Codes billed separately that a coding edit says belong together.
4. ER level against a low-acuity diagnosis. A high ER level for a minor condition.
5. Wrongful denial. A denial that conflicts with the coverage terms supplied.

All amounts are integer minor units. A flagged charge is an item to check with the provider or plan.

## Filing

Download a dispute, claim or appeal packet and submit it through the official insurer or hospital portal. Hospitals and insurers cannot see a Marrow review. They get only what the patient submits.
