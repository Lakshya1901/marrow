# Marrow

**Stop hidden hospital overcharges in seconds.**

**Private by design. Relentless on billing errors.**

Marrow helps patients compare a medical bill with what their insurer says they owe, find charges worth questioning, and prepare a dispute, reimbursement claim, or appeal. The original bill stays on their device.

[Public app](https://usemarrow.web.app/) · [Source](https://github.com/Lakshya1901/marrow) · [Architecture](docs/how-it-works.md) · [Firebase logic](https://usemarrow.web.app/firebase-logic) · [#BuildHybridAI rules](https://firebasehybridaihackathon.devpost.com/rules)

## Project description

Casey Nguyen, a fictional patient, receives one hospital statement for three visits. Marrow identifies up to $3,982 in potential savings. The possible duplicate knee MRI accounts for $490, two potentially overlapping lab charges account for $42, and a denied brain MRI accounts for $3,450. The billing office can verify the duplicate and lab charges. The brain MRI depends on the plan’s terms and the insurer’s appeal decision. A separate emergency room benchmark flags a question for the billing office and contributes nothing to the estimate.

Patients can check charges, inspect published rate and coding sources, review the exact fields used for optional online AI, and download a packet. The patient can then attach it in the insurer’s official portal. A billing office or insurer decides whether to correct a charge.

## How Marrow uses Firebase

- **Firebase AI Logic** keeps raw extraction on Gemini Nano in `ONLY_ON_DEVICE`. Local parsing and OCR cover cases where Nano is unavailable. Explanations can use `ONLY_ON_DEVICE` or, when the patient allows online fallback, `PREFER_ON_DEVICE`. Optional letter wording can use `ONLY_IN_CLOUD` with the validated summary. The app displays the inference source reported by the SDK.
- **App Check** supplies limited-use tokens for online AI when configured. **Remote Config** sets the benchmark flag threshold and can turn off online AI help. It cannot grant consent.
- **Hosting** serves the app, OCR assets, and public data. **Firestore** serves public reference metadata and stores opt-in checklists scoped to a Firebase **Anonymous Auth** session. **Performance Monitoring** records real browser processing times using duration-only custom traces. Remote Config also controls the allowlisted online model and optional public notice.

## How the project was built

Antigravity helped build the first version. Codex helped build the patient review, compare statements locally, separate confirmed insurance payments from adjustments, add opt-in hybrid explanation, and make the claim packet and data provenance testable. Confirm the original project start date before answering Devpost’s question about pre-existing projects.

## Judge walkthrough

1. Open Marrow and select **Try an example**. Review the $3,982 estimate and the four charges included.
2. Compare the matching knee MRI lines, then review the lab charges and denial. Use the separate **Try the MRI comparison** example to see the hospital and insurer amounts side by side.
3. Expand **Explain with Firebase AI**. On supported Chrome desktop with Nano ready, choose **Explain on this device**. Verify the result badge. On a browser without Nano, review the payload, allow online fallback, and verify the cloud result badge.
4. Under **Take the next step**, select **Appeal an insurance decision**. Edit and download the packet. The example supports packet downloads. Portal filing is available when you open your own bill.
5. Preview and save the de-identified checklist. Return to the landing page to change its status or delete it.
6. Open **How it works** for the architecture and datasets, then **Firebase logic** to inspect App Check, Remote Config, the public catalog, the anonymous session, and observed processing times.

## Demo transcript and shot list

Target **2:40–2:50**. Use the fictional multi-visit bill and the separate MRI comparison for the recording. Capture genuine inference badges. The narration below describes the code’s behavior. Show the two processing routes once they’ve returned a result in the recording setup.

| Time | Show | Narration |
| --- | --- | --- |
| 0:00–0:18 | Multi-visit example and estimate. Cut to the Marrow headline. | “Three visits. One hospital statement. In this fictional example, Casey has almost four thousand dollars in charges worth questioning. But which ones belong on the bill, and who can fix them? This is Marrow. Stop hidden hospital overcharges in seconds.” |
| 0:18–0:52 | Open the multi-visit example and show the itemized estimate. | “There’s $490 for a possible duplicate knee MRI and $42 for two lab tests that may already be included in a panel. The remaining $3,450 is a denied brain scan. That’s the biggest amount, and it depends on the insurer’s decision. The emergency room benchmark gives Casey another question to ask and stays out of the savings total.” |
| 0:52–1:30 | Explain on a supported Chrome desktop. Show the preview and then a separate browser without Nano using opt-in fallback. | “A medical bill reveals a lot about you. Marrow reads the original locally. Firebase AI Logic can explain the finding with Gemini Nano on the device. In a browser without Nano, I preview the billing fields and allow cloud fallback. Here’s the result from Gemini Flash Lite. The local rules produced the same dollar amounts in both browsers.” |
| 1:30–2:06 | Open the suggested hospital question, then select the insurance appeal and download the PDF. | “Casey has two places to go. Ask the billing office why the knee scan appears twice and whether those tests were billed separately for a reason. For the denied brain scan, prepare an appeal packet, then open the insurer’s official portal and choose what to attach.” |
| 2:06–2:32 | Save a checklist, then open Firebase logic. | “This checklist has just the fields shown here. Firebase Auth gives this browser an anonymous session, and Firestore keeps its checklist private. In Firebase logic, you can see App Check, the active Remote Config values, and the times for processing paths we actually ran.” |
| 2:32–2:48 | Return to the headline and show the web URL and repository. | “Before you pay a confusing medical bill, check what you actually owe. Try an example at usemarrow.web.app. Stop hidden hospital overcharges in seconds.” |

## Recording and release notes

- Keep screenshots of the itemized savings estimate, both observed AI routes, the appeal packet, and the dataset table.
- The YouTube link is pending. Publish the actual video and use its URL in Devpost. The home page temporarily links to youtube.com.
- A supported Chrome inference run must be observed before claiming a successful on-device demo. Confirm App Check, Remote Config and the optional Firestore record on the hosting project you record.
- Marrow prepares a handoff to an official portal. The insurer receives documents only when the patient submits there. The patient records any status shown in Marrow.
