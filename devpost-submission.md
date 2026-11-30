# Marrow

Stop overpaying medical bills, without your bill ever leaving your device.

## Inspiration

Medical bills are hard to read and full of private details. Patients who want help are usually told to upload the whole bill to a chatbot or an advocacy service. Many give up and pay. We wanted a way to check a bill without handing it over.

Firebase AI Logic hybrid inference made that possible. It lets one app choose, per step, whether the model runs on the device or in the cloud.

## What it does

Marrow checks a medical bill for billing errors in the browser. A rules engine looks for five problems: duplicate charges, prices above the published CMS rate, unbundled codes, an ER level that does not match a minor diagnosis, and denials that conflict with coverage terms.

Then AI helps explain. Each flagged charge gets a plain-English explanation. Gemini Nano on the device answers first. If it is not available, the patient can allow a cloud fallback after previewing exactly what would be sent. A privacy router panel on every review shows where each step ran, how many bytes were sent and how long it took.

The patient can then suggest letter wording online, edit it, and download an appeal packet. The review works offline. A de-identified checklist tracks the dispute from Reviewing to Resolved, with no sign-up.

AI explains and rules calculate. Every dollar amount comes from the rules engine, and numbers are stripped from AI text.

## How we built it

Next.js 15 and React 19, exported as a static site on Firebase Hosting.

Firebase services:
- Firebase AI Logic hybrid inference. ONLY_ON_DEVICE reads the raw bill with Gemini Nano and never falls back to the cloud. PREFER_ON_DEVICE explains findings. ONLY_IN_CLOUD suggests letter wording from de-identified findings. We read the inference source from each response and show it.
- App Check with reCAPTCHA Enterprise and limited-use tokens, so there is no backend proxy or stored API key.
- Remote Config for the price threshold, cloud model name, a cloud kill switch and a site notice.
- Anonymous Authentication and Cloud Firestore. Checklists are owner-only. Public catalog documents are read-only.
- Performance Monitoring with duration-only traces.
- Firebase Hosting with a service worker for offline use.

Data comes from dated public sources: the CMS Physician Fee Schedule and Clinical Laboratory Fee Schedule, NCCI code pairs and X12 remittance codes. We made nine realistic fictional sample bills. Unit tests and Playwright uploads check the expected result of each.

We used AI coding tools: Antigravity for the first version, then Codex and Claude Code for the review flow, tests, documentation and diagrams.

## Challenges

- Keeping raw bills local while still using cloud AI. We split the work by sensitivity and blocked cloud fallback for raw bills in code.
- Models can invent numbers. We keep them away from amounts and strip numbers from their text.
- Most browsers do not have Gemini Nano yet. The cloud fallback, consent preview and a "Simulate no Nano" switch in the Route lab let anyone test both paths.
- Showing the real source of each answer instead of assuming it.

## Accomplishments

- All three AI Logic inference modes in one product, each for a reason tied to data sensitivity.
- A privacy router panel that makes the routing visible on every review.
- A full review that runs offline.
- Nine sample bills with verified expected results, so judges can test without a real bill.
- No backend to run.

## What we learned

- Hybrid inference is a privacy tool, not only a latency tool.
- Consent is more convincing with a visible payload preview.
- Showing where each step ran builds more trust than describing it.
- Clear rules for what AI may and may not do make safety checks simple.

## What's next

- Test on more real, de-identified bills and publish honest results.
- More countries and rate schedules.
- More coverage terms and appeal types.
- Support for more document formats.

## Built with

firebase-ai-logic, gemini-nano, gemini, firebase-hosting, firebase-app-check, firebase-remote-config, firebase-authentication, cloud-firestore, firebase-performance-monitoring, next.js, react, typescript, tailwindcss, tesseract.js, jspdf, playwright, vitest, model-context-protocol, antigravity, codex, claude-code

## Try it

- Live app: https://usemarrow.web.app
- Sample bills: https://usemarrow.web.app/samples
- Firebase logic: https://usemarrow.web.app/firebase-logic
- Source: https://github.com/Lakshya1901/marrow
- Hackathon rules: https://firebasehybridaihackathon.devpost.com/rules

## Judge walkthrough

1. Open https://usemarrow.web.app and choose "Try an example". Review the fictional bill and its savings estimate of up to $3,982.
2. Look at the privacy router panel. It shows where each step ran: on device, cloud or rules engine.
3. In step 2, Understand, choose "Explain on this device (Gemini Nano)" if Nano is ready. Without it, preview the payload, allow online fallback and run it. Check the badge on the result.
4. In step 3, Act, choose "Appeal an insurance decision", edit it, and download the packet.
5. Open "Sample bills" and upload any of the nine fictional bills. Each shows its expected result.
6. Open "Firebase logic". Read the master table, then use the Route lab to run a fixed payload through each mode. Turn on "Simulate no Nano" to see the cloud path.
7. Optional: turn Wi-Fi off and review an example. It still works.

## Demo video shot list (target 2:45, under 3:00)

0:00 to 0:15, problem hook. A confusing hospital bill. "Three visits, one statement, and no idea what is wrong."

0:15 to 0:45, example review. "Try an example". Show the $3,982 estimate and the flagged charges.

0:45 to 1:20, privacy router and on-device explanation. Show the panel, then "Explain on this device (Gemini Nano)" with the on-device badge.

1:20 to 1:50, cloud fallback. In a second browser without Nano, or the Route lab with "Simulate no Nano", preview the payload, allow it and show the cloud badge. Note that the rules engine gave the same amounts.

1:50 to 2:05, offline. Turn on airplane mode and run the review again.

2:05 to 2:20, appeal packet. Step 3, Act: choose the appeal, edit and download.

2:20 to 2:40, Firebase logic page. Master table, App Check status, Remote Config values.

2:40 to 2:45, closing. Show usemarrow.web.app and say the tagline: stop overpaying medical bills, without your bill ever leaving your device.
