# Marrow | Check your medical bill

- **Platform:** Web (Chrome)
- **Code:** [Lakshya1901/marrow](https://github.com/Lakshya1901/marrow)
- **Demo source:** [GitHub main](https://github.com/Lakshya1901/marrow/tree/main)
- **HTTPS demo:** [usemarrow.web.app](https://usemarrow.web.app/)
- **YouTube:** Pending live recording

## Project description

When something on a medical bill looks wrong, it can be hard to tell which charge to question or what to say to the billing office. Marrow reads a bill in your browser, shows the entries worth checking, and prepares a message or letter you can review before sending.

The synthetic example follows one statement across three visits. Two entries list the same knee MRI on the same date. The second entry assigns $490 to the patient. Marrow shows that amount as potential savings if the billing office confirms and removes the duplicate. The chart also shows the emergency-room, lab, and denied imaging charges on the same bill.

## How Marrow uses Firebase AI Logic

- **Read the bill.** Raw photos and scanned documents use Gemini Nano through `ONLY_ON_DEVICE` when supported.
- **Explain the findings.** `PREFER_ON_DEVICE` sends structured billing facts to Firebase AI Logic after an outbound-payload check. The SDK can fall back to the cloud. Marrow displays the inference source returned by the SDK.
- **Help write a letter.** `ONLY_IN_CLOUD` can suggest wording from the validated summary and optional coverage terms. The local template works independently of AI.

TypeScript rules calculate the findings and savings. Firebase App Check protects cloud requests when configured. Remote Config can change the threshold for flagging a price comparison. Amounts come from the bill and dated published pricing snapshots. The privacy panel shows the exact structured data admitted to the online request.

## What changed during the event

Antigravity helped build the first version. Codex helped turn the original auditor into a patient-facing flow with a combined example, charge charts, an estimate tied to the patient's share, an editable letter and a privacy panel. Codex also helped add validators and tests for the three AI routes.

## Judge instructions

Open Marrow in Chrome. Choose **Download sample bill (PDF)** and upload it with **Check my bill**, or choose **Try an example**. Review the two MRI lines and the $490 estimate. Open **How we checked** to see the observed processing route and **How we protect your details** to inspect the planned outbound fields. Choose **Start resolving this bill** to edit the draft or download a PDF.

## Recording plan (2:55)

- **0:00–0:35.** Open the HTTPS demo, choose the example, and explain the two MRI lines and the $490 share.
- **0:35–1:05.** Show the editable letter and download the PDF.
- **1:05–1:50.** In Chrome with Nano ready, show an actual on-device result and the App Check status.
- **1:50–2:30.** On a browser or profile without Nano, show the cloud fallback, then open the exact outbound JSON.
- **2:30–2:55.** Open the source link, describe the local fallback, and show the demo and repository URLs.

Capture the combined review, both observed inference badges, and the privacy payload. Use synthetic bills in the recording.

## Release status

The example, PDF scanning, dated benchmark comparisons and letter export work on free Firebase Hosting. The deployed cloud fallback returned an explanation at the public URL. Production App Check verification on this hostname remains pending. A successful Gemini Nano run still needs verification on supported Chrome. The filing and email features prepare a handoff for the user. The final YouTube link and Devpost registration and submission remain pending.
