# Marrow

**Make every charge answer for itself.**

Marrow helps patients compare a medical bill with what their insurer says they owe, find charges worth questioning, and prepare a dispute, reimbursement claim, or appeal. The original bill stays on their device.

[Public app](https://usemarrow.web.app/) · [Source](https://github.com/Lakshya1901/marrow) · [Architecture](docs/how-it-works.md) · [#BuildHybridAI rules](https://firebasehybridaihackathon.devpost.com/rules)

## Project description

Casey receives a hospital bill for $1,020 after one knee MRI and an office visit. The hospital lists two identical scan charges. Casey’s insurer says the patient owes $530 for the same care. Marrow puts the two statement amounts side by side and shows exactly where the extra $490 comes from in this fictional example.

Patients can check charges, inspect published rate and coding sources, review the exact fields used for optional online AI, and download a packet. The patient can then attach it in the insurer’s official portal. A billing office or insurer decides whether to correct a charge.

## How Marrow uses Firebase

- **Firebase AI Logic** keeps raw extraction on Gemini Nano in `ONLY_ON_DEVICE`. Local parsing and OCR cover cases where Nano is unavailable. Explanations can use `ONLY_ON_DEVICE` or, when the patient allows online fallback, `PREFER_ON_DEVICE`. Optional letter wording can use `ONLY_IN_CLOUD` with the validated summary. The app displays the inference source reported by the SDK.
- **App Check** supplies limited-use tokens for online AI when configured. **Remote Config** sets the benchmark flag threshold and can turn off online AI help. It cannot grant consent.
- **Hosting** serves the app, OCR assets, and public data snapshots. **Cloud Firestore** supports a read-only record for the public dataset release when provisioned. The app includes a bundled copy.

## How the project was built

Antigravity helped build the first version. Codex helped build the patient review, compare statements locally, separate confirmed insurance payments from adjustments, add opt-in hybrid explanation, and make the claim packet and data provenance testable. Confirm the original project start date before answering Devpost’s question about pre-existing projects.

## Judge walkthrough

1. Open Marrow and select **Try the $490 example**. Read the $1,020 hospital amount, $530 insurer amount, and $490 gap.
2. Review the matching charges and see which dollars were actually paid by insurance. The synthetic documents are also downloadable from the home page.
3. Expand **Explain with Firebase AI**. On supported Chrome desktop with Nano ready, choose **Explain on this device**. Verify the result badge. On a browser without Nano, review the payload, allow online fallback, and verify the cloud result badge.
4. Under **Take the next step**, select **Prepare an insurance claim**. Edit and download the packet. The example supports packet downloads. Portal filing is available when you open your own bill.
5. Open **How it works** for both diagrams, the public data releases, and the comparison with existing tools.

## Demo transcript and shot list

Target **2:40–2:50**. Use the fictional bill and EOB for every shot. Capture genuine inference badges. The narration below describes the code’s behavior. Show the two processing routes once they’ve returned a result in the recording setup.

| Time | Show | Narration |
| --- | --- | --- |
| 0:00–0:18 | Hospital amount and EOB side by side. Cut to the Marrow headline. | “One knee scan. Two charges. The hospital asks Casey for $1,020. The insurer says Casey owes $530 for the same care. Which number should Casey pay attention to? This is Marrow. Make every charge answer for itself.” |
| 0:18–0:52 | Open the $490 example, show lines 1 and 3, and point to the insurance segment. | “Marrow puts the two statements side by side. There’s $490 to ask about, and you can see the two matching MRI charges. The chart shows what insurance actually paid and calls out the rest separately. The billing office can verify whether both charges belong.” |
| 0:52–1:30 | Explain on a supported Chrome desktop. Show the preview and then a separate browser without Nano using opt-in fallback. | “A medical bill reveals a lot about you. Marrow reads the original locally. Firebase AI Logic can explain the finding with Gemini Nano on the device. In a browser without Nano, I preview the billing fields and allow cloud fallback. Here’s the result from Gemini Flash Lite. The local rules produced the same dollar amounts in both browsers.” |
| 1:30–2:06 | Open the suggested hospital question, then select the insurance claim option and download the PDF. | “Casey can ask the hospital to reconcile the $490 difference. For a reimbursement claim, Marrow prepares a packet with the itemized charges and a checklist. The patient opens their insurer’s own portal, chooses what to attach, and submits it there.” |
| 2:06–2:32 | Scroll through How it works, the diagrams, and the dated dataset table. | “Firebase Hosting serves the app. App Check protects the online requests when enabled, and Remote Config controls the price flag and availability of cloud help. The public data behind each check is listed here so patients can see what Marrow used.” |
| 2:32–2:48 | Return to the headline and show the web URL and repository. | “Before you pay a confusing medical bill, check what you actually owe. Try the $490 example at usemarrow.web.app. Make every charge answer for itself.” |

## Recording and release notes

- Keep screenshots of the statement comparison, both observed AI routes, the packet preview, and the dataset table.
- The YouTube link is pending. Publish the actual video and use its URL in Devpost. The home page temporarily links to youtube.com.
- A supported Chrome inference run must be observed before claiming a successful on-device demo. Confirm App Check, Remote Config and the optional Firestore record on the hosting project you record.
- Marrow prepares a handoff to an official portal. The insurer receives documents only when the patient submits there. The patient records any status shown in Marrow.
