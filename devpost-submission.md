# Marrow | Check your medical bill

- **Platform:** Web (Chrome)
- **Code:** [Lakshya1901/marrow](https://github.com/Lakshya1901/marrow)
- **Demo source:** [GitHub main](https://github.com/Lakshya1901/marrow/tree/main)
- **HTTPS demo:** [usemarrow.web.app](https://usemarrow.web.app/)
- **YouTube:** Pending live recording

## Project description

A medical bill can contain names, addresses and sensitive health information. Marrow reads the original on your device, checks itemized charges against billing rules, and can explain a finding online using a validated summary with personal details removed. In a 2023 KFF survey, 27% of insured U.S. adults said their insurer had paid less than expected for a medical bill at least once in the previous year. [KFF survey](https://www.kff.org/affordable-care-act/kff-survey-of-consumer-experiences-with-health-insurance/)

Casey Nguyen, a fictional patient, receives one statement covering three visits. Two entries list the same knee MRI on the same date. The second entry assigns $490 to the patient. Marrow shows that amount as potential savings if the billing office confirms and removes the duplicate. The combined example shows $3,982 in patient charges worth reviewing across the possible duplicate, overlapping lab charges, and denied imaging. Any correction depends on what the provider or insurer confirms. The downloadable MRI-only sample still shows $490 in potential savings.

## How Marrow uses Firebase AI Logic

- **Read the bill.** Raw photos and scanned documents use Gemini Nano through `ONLY_ON_DEVICE` when supported. This keeps the unredacted input local. Tesseract provides non-generative local transcription when image inference is unavailable.
- **Explain the findings.** `PREFER_ON_DEVICE` sends structured billing facts to Firebase AI Logic after an outbound-payload check. The explanation can follow the available hardware because it uses validated billing facts. An unsuccessful device attempt can retry once in the cloud. Marrow displays the inference source returned by the SDK.
- **Help write a letter.** `ONLY_IN_CLOUD` can suggest wording from the validated summary and optional coverage terms. This gives the model room to suggest wording for the recipient and coverage situation. The local letter and PDF stay available offline.

TypeScript rules calculate the findings and savings. Firebase App Check protects cloud requests when configured. Remote Config can change the threshold for flagging a price comparison. Amounts come from the bill and dated published pricing snapshots. The privacy panel shows the exact structured data admitted to the online request.

## What changed during the event

Antigravity helped build the first version. Codex helped turn the original auditor into a patient-facing flow with a combined example, charge charts, an estimate tied to the patient's share, an editable letter and a privacy panel. Codex also helped add validators and tests for the three AI routes, non-generative OCR, a downloadable sample bill and free Firebase Hosting. Confirm the original project start date before choosing the pre-existing-app answer on Devpost.

## Judge instructions

Open Marrow in Chrome. Choose **Download sample bill (PDF)** and upload it with **Check my bill**, or choose **Try an example**. Review the two MRI lines and the $490 estimate on the downloaded sample, or expand the included charges under the $3,982 combined example. Open **How we checked** to see the observed processing route and **How we protect your details** to inspect the planned outbound fields. Choose **Start resolving this bill** to edit the draft or download a PDF.

## Recording plan (2:55)

- **0:00–0:20.** Introduce Casey’s bill and the KFF survey statistic.
- **0:20–1:15.** Upload the synthetic photo and show a genuine device reading badge. Open the redaction view and inspect the structured payload.
- **1:15–2:00.** Show a successful on-device explanation and the same explanation path using cloud fallback in a browser without Nano.
- **2:00–2:30.** Request cloud wording, take the browser offline, and download the local letter.
- **2:30–2:55.** Show the three Firebase AI Logic modes in the source and close with the public demo and code links.

Capture the combined review, both observed inference badges, and the privacy payload. Use synthetic bills in the recording.

## Release status

The example, PDF scanning, dated benchmark comparisons and letter export work on free Firebase Hosting. The hosted app returned both an explanation and letter wording in fresh Chrome sessions. One session attached a valid production App Check token to the explanation request. A separate session received an attestation error. Remote Config was published and the live review displayed the 3× remote threshold. A successful Gemini Nano run still needs verification on supported Chrome. The filing and email features prepare a handoff for the user. The final YouTube link and Devpost registration and submission remain pending.
