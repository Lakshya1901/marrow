# Marrow

**Stop hidden hospital overcharges in seconds.**

**Private by design. Relentless on billing errors.**

Compare a medical bill with what insurance says you owe, flag questionable charges, and prepare a dispute or claim packet. The original bill stays on your device.

[Open Marrow](https://usemarrow.web.app/) · [How it works](https://usemarrow.web.app/how-it-works) · [Firebase logic](https://usemarrow.web.app/firebase-logic) · [Architecture](docs/how-it-works.md) · [Firebase architecture](docs/firebase-logic.md) · [Dataset](src/data) · [Firebase setup](FIREBASE_SETUP.md)

## Try it

Choose **Try an example**. The fictional bill shows up to $3,982 in potential savings across a possible duplicate, overlapping lab charges, and a denied scan. See what would need to change, preview the data used for optional AI, and download a packet.

```sh
npm ci
npm run dev
```

## Firebase stack

| Firebase service | Responsibility and boundary |
| --- | --- |
| Hosting | Delivers the static app, OCR assets, and bundled reference data. Upload processing is local. |
| AI Logic | `ONLY_ON_DEVICE` can read the original locally. `PREFER_ON_DEVICE` can explain validated findings with optional cloud fallback. `ONLY_IN_CLOUD` suggests wording after a separate action. The rules engine calculates billing amounts. |
| App Check | Uses reCAPTCHA Enterprise in production. AI Logic requests limited-use tokens when configured. Replay protection also depends on service enforcement. |
| Remote Config | Changes the benchmark threshold, cloud switch, allowlisted model, and public notice. The cloud switch is gated by App Check and user consent. |
| Firestore | Serves public catalog documents and stores opt-in owner-scoped checklists with a fixed field schema. |
| Authentication | Provides an anonymous browser session for checklist access. Clearing browser data or signing out can end access to the anonymous UID. |
| Performance Monitoring | Records six client timing paths, using duration-only custom traces. Firebase may collect default SDK metadata such as browser and app URL. |

## How the options compare

| Capability | Marrow | Cloud chatbots | [Goodbill](https://www.goodbill.com/) | [CMS guides](https://www.cms.gov/medical-bill-rights) | [Dollar For](https://forms.dollarfor.org/eligibility_screener.php) |
| --- | --- | --- | --- | --- | --- |
| Original bill | Stays on device | Upload and retention vary | Service intake | Patient reads the guide | Assistance screening intake |
| Billing calculations | Integer minor-unit rules | Generated answers need checking | Advocacy team review | Explains how to check | Assistance eligibility |
| AI gateway | App Check limited-use tokens | Product-specific | Service intake | Public reference | Screener |
| Live controls | Remote Config and public Firestore catalog | Product-specific | Service procedures | Published guidance | Hospital policies |
| Continuity | Optional anonymous checklist | Product-specific history | Case follow-up | Patient-managed | Application support |
| Timing visibility | Device and cloud path timings | Product-specific | Case turnaround | Public reference | Screener |

Built for #BuildHybridAI 2026. [Demo script and judge steps](devpost-submission.md)
