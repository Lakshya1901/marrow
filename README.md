# Marrow

Marrow helps people check an itemized medical bill and find a specific question to ask their provider or insurer.

## Try it locally

```sh
npm ci
npm run dev
```

Open http://localhost:3000 and choose **Try an example**. The combined sample covers a repeated knee MRI charge, an emergency-room billing level, bloodwork that may overlap, and an MRI insurance denial. It includes a chart of billed charges. Choose **Start resolving this bill** to review a draft, download a PDF, or find the U.S. insurance complaint directory. With your own bill, enter a verified billing address to open the draft in your email app. The example, checks on supported structured bills, and local letter work without Firebase credentials.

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

The [Chrome release plan](.kiro/specs/marrow-platform/tasks.md) tracks implementation, usability testing and submission readiness.

## #BuildHybridAI judge verification

| Feature | Firebase AI Logic mode | Input |
| --- | --- | --- |
| A · Read a scanned bill or photo | `ONLY_ON_DEVICE` | Original file contents, kept on the device |
| B · Explain findings | `PREFER_ON_DEVICE` | Validated billing codes, amounts and rule findings |
| C · Suggest letter wording | `ONLY_IN_CLOUD` | The same summary plus applied coverage terms if supplied |

1. Open **Try an example** for the combined statement, or choose a single-rule example under **More examples**. The file picker accepts `.edi` and `.x12` for local EDI review.
2. On supported Chrome hardware, expand **How we checked**. If Nano is downloadable, choose **Prepare private device reader (Gemini Nano)**. Read the SDK-reported processing badge after a successful explanation. Check again on a browser without the device model to observe the cloud fallback.
3. With the model ready, upload a synthetic photo or scanned PDF to exercise Feature A. On an unsupported device, the same upload offers a text-based alternative. The raw file stays local.
4. Under **How we protect your details**, compare masked fields with their redaction tokens and inspect the exact serialized Feature B payload. Under **Take the next step → Other options**, request wording to exercise Feature C. Applied coverage terms have their own payload preview.
5. In the Firebase console, enable AI Logic and App Check for the web app. Register the deployed domain with the reCAPTCHA Enterprise site key. For localhost, keep the reCAPTCHA site key configured and set and register an App Check debug token as documented in `.env.example`. Confirm App Check under **How we checked**.
6. In Firebase Remote Config, publish the numeric parameter `cms_overcharge_multiplier` above 1. Marrow uses the published value when fetched and a local threshold otherwise. Disable network access to exercise the local audit, dated price snapshots and letter download. On-device extraction also requires the model to have been prepared.

Firebase App Hosting uses the Blaze plan. Connect the project repository as a Next.js backend. Supply the public Firebase web app values and `NEXT_PUBLIC_RECAPTCHA_ENTERPRISE_SITE_KEY` from `.env.example` with build-time availability alongside the threshold in `apphosting.yaml`. Register the live hostname with reCAPTCHA Enterprise and publish `cms_overcharge_multiplier` as a number in Firebase Remote Config. For local testing with `npm run dev`, set the debug flag to `true` in `.env.local`, register the browser-generated token for the web app, and reload. Keep the debug setting and any registered token out of deployment configuration. The MIT license applies to Marrow's source. Published rate snapshots retain their original source terms. [App Hosting setup](https://firebase.google.com/docs/app-hosting/get-started) · [Environment configuration](https://firebase.google.com/docs/app-hosting/configure)
