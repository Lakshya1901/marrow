# Marrow

Marrow helps people check an itemized medical bill and find a specific question to ask their provider or insurer. In a 2023 KFF survey, 27% of insured U.S. adults said their insurer had paid less than they expected for a medical bill at least once in the previous year. [KFF survey](https://www.kff.org/affordable-care-act/kff-survey-of-consumer-experiences-with-health-insurance/)

## 30-second quickstart

1. Open the demo in Chrome and choose **Try an example**. [Open Marrow](https://usemarrow.web.app/)
2. Read the finding. Casey Nguyen, a fictional patient, sees the same knee MRI billed twice. The combined example shows $3,982 in potential savings, including $490 for the possible duplicate. The downloadable MRI-only bill shows $490 in potential savings if the billing office confirms and removes the duplicate.
3. Read the processing badge next to the AI explanation. Expand **How we checked** to see the processing details and the published benchmark threshold.

## Architecture

```mermaid
flowchart LR
    Bill[Original bill on device] --> Nano[Firebase AI Logic · ONLY_ON_DEVICE]
    Bill --> OCR[Non-generative browser OCR fallback]
    OCR --> Nano
    OCR --> Rules[Local billing checks]
    Nano --> Rules
    Rules --> Guard[Remove identifiers and validate fields]
    Guard --> Explain[Firebase AI Logic · PREFER_ON_DEVICE]
    Explain --> Device[On-device explanation]
    Explain --> Cloud[Cloud explanation when needed]
    Guard --> Draft[Firebase AI Logic · ONLY_IN_CLOUD]
    Draft --> Wording[Cloud wording on request]
    Rules --> PDF[Local PDF letter]
```

The English OCR scanner transcribes images locally using Tesseract. It is a non-generative fallback. Firebase AI Logic handles the generative reading, explanation and drafting operations. The cloud receives validated structured facts such as billing codes, amounts and findings. The original image and raw bill text stay on the device.

## Try it locally

```sh
npm ci
npm run dev
```

Open http://localhost:3000 and choose **Try an example**. The combined sample covers a repeated knee MRI charge, an emergency-room billing level, bloodwork that may overlap, and an MRI insurance denial. It includes a chart of billed charges. Choose **Start resolving this bill** to prepare a doctor or hospital billing dispute, an insurance claim cover letter, an appeal, or a U.S. state insurance complaint. Each option explains which documents to attach and where to submit them. With your own bill, enter a verified billing address to open the draft in your email app. The example, checks on supported structured bills, and local letter work without Firebase credentials.

## Firebase AI Logic on Chrome

Copy `.env.example` to `.env.local` and enter the configuration from your Firebase web app. Enable Firebase AI Logic and register the web app with App Check. Configure the reCAPTCHA Enterprise site key for the hosted domain. Use a registered App Check debug token only on localhost and keep it out of the repository. [Firebase hybrid inference setup](https://firebase.google.com/docs/ai-logic/hybrid)

- Bill photos and unstructured text are read with `ONLY_ON_DEVICE` when Chrome's device model is available. If a download is needed, **Prepare private device reader (Gemini Nano)** starts it.
- Explanations use `PREFER_ON_DEVICE`. The SDK may use cloud inference on unsupported devices. The prompt contains selected codes, charge amounts and structured findings.
- **Suggest wording online** uses `ONLY_IN_CLOUD`. The downloaded local letter is also available offline.

Verify the hosted build with a synthetic bill. Open **How we checked** to see the processing location from the SDK response. Confirm an explanation on a device with the local model and another with cloud fallback. Then try a photo on the unsupported device and confirm Marrow offers local alternatives.

## Rates and coverage

Use **Change country** to search countries and territories. Marrow switches between published, dated pricing snapshots where it has a compatible rate. Coverage is limited by the service, tariff, currency and applicable dates. These rates are public benchmarks. Check the bill or explanation of benefits for the amount the patient owes.

## Project checks

```sh
npm run typecheck
npm test
npm run check:compliance
npm run build
```

Use the [Firebase setup guide](FIREBASE_SETUP.md) to register the web app, test both inference routes and deploy Marrow.

## #BuildHybridAI judge verification

| Feature | Firebase AI Logic mode | Input |
| --- | --- | --- |
| A · Read a scanned bill or photo | `ONLY_ON_DEVICE` | Original file contents, kept on the device |
| B · Explain findings | `PREFER_ON_DEVICE` | Validated billing codes, amounts and rule findings |
| C · Suggest letter wording | `ONLY_IN_CLOUD` | The same summary plus applied coverage terms if supplied |

1. Choose **Try an example** for the combined statement or upload the **Download sample bill (PDF)** file for the duplicate MRI example. The file picker accepts `.edi` and `.x12` for local EDI review.
2. On supported Chrome hardware, expand **How we checked**. If Nano is downloadable, choose **Prepare private device reader (Gemini Nano)**. Read the SDK-reported processing badge after a successful explanation. Check again on a browser without the device model to observe the cloud fallback.
3. With the model ready, upload a synthetic JPG, PNG, or scanned PDF to exercise Feature A. If Chrome’s model is unavailable or finds no charges, Marrow scans the image in your browser using English OCR. It scans up to three image pages per PDF and can read selectable text from mixed PDFs. The raw file stays local.
4. Under **How we protect your details**, compare masked fields with their redaction tokens and inspect the exact serialized Feature B payload. Under **Take the next step**, choose **Suggest wording online** below the message to exercise Feature C. Applied coverage terms have their own payload preview.
5. In the Firebase console, enable AI Logic and App Check for the web app. Register the deployed domain with the reCAPTCHA Enterprise site key. For localhost, keep the reCAPTCHA site key configured and set and register an App Check debug token as documented in `.env.example`. Confirm App Check under **How we checked**.
6. In Firebase Remote Config, publish the numeric parameter `cms_overcharge_multiplier` above 1. Marrow uses the published value when fetched and a local threshold otherwise. Disable network access to exercise the local audit, dated price snapshots and letter download. On-device extraction also requires the model to have been prepared.

Firebase App Hosting uses the Blaze plan. For App Hosting, connect the project repository as a Next.js backend. Supply the public Firebase web app values from `.env.example` as build-time variables in the backend settings. Keep the App Check debug token local. The MIT license applies to Marrow's source. Published rate snapshots retain their original source terms. [App Hosting setup](https://firebase.google.com/docs/app-hosting/get-started) · [Environment configuration](https://firebase.google.com/docs/app-hosting/configure)
