# Marrow · #BuildHybridAI 2026 submission plan

**Enter Web (Chrome). Target the Grand Prize and Best Web/Chrome App.** Give a judge a synthetic medical bill they can download, upload, understand, and act on. Build the demonstration around one repeated MRI charge, the patient’s $490 share, and a letter that cites the two lines in question.

**Official deadline:** Monday, November 30, 2026 at 2:00 p.m. Pacific, or **Tuesday, December 1 at 3:30 a.m. IST**. **Team target:** submit by **Monday, November 30 at 10:30 p.m. IST**, leaving five hours for upload or submission problems. The Grand Prize is $10,000 across all categories. Best Web/Chrome App is $3,000. Judges decide placement. [Event and prizes](https://firebasehybridaihackathon.devpost.com/) · [Official rules, sections 4, 6 and 8](https://firebasehybridaihackathon.devpost.com/rules)

## Starting point · November 29

- The updated local Chrome build showed the $490 example at phone and desktop widths and exported the billing-office PDF. An image-only PDF went through local OCR. All 25 automated tests passed in the latest review.
- That review showed **App Check unconfigured** and **Gemini Nano unavailable**. Firebase calls exist in source. Successful device and cloud responses from the release build still need verification.
- The public MIT-licensed repo reviewed at `0f82df2` predates the local OCR and branding changes. Its GitHub Website field was empty. The working folder and nested older checkout contain different releases.
- The connected Devpost account returned zero projects. The local draft lists the hosted demo and video as pending. Revise it after the recorded tests. [Public repository](https://github.com/Lakshya1901/marrow) · [Submission draft](devpost-submission.md)

## The official scorecard

Stage One checks viability, challenge fit, and required deliverables. Stage Two averages four equally weighted scores from 1 to 5. Ties are compared in the published order below. The estimates and proposed demonstrations are Marrow’s own assessment. [Judging rules](https://firebasehybridaihackathon.devpost.com/rules)

| Official criterion | Current estimate | What a judge should be able to verify |
|---|---:|---|
| Technological Implementation | 3/5 | The same release produces an actual on-device Firebase response and an actual redacted cloud fallback. Uploading the statement yields a traceable finding. |
| Design | 4/5 | On a phone the judge sees the questionable charge, why $490 matters, and how to review the billing-office message. |
| Potential Impact | 4/5 | First-time users can identify the issue, explain the conditional estimate, and prepare an inquiry. The write-up reports observations. |
| Quality of the Idea | 4/5 | The original document stays local even when an explanation needs cloud inference. Rules ground the financial estimate in what the statement says. |

## Work backward from submission

These are proposed checkpoints in IST. One person can own every row. Start preparing the device and recruiting testers early because both depend on availability.

| Finish by | Owner | Deliverable |
|---|---|---|
| Nov 30, 9 a.m. | Submitter and developer | Confirm the Devpost account, open an event draft, reconcile the checkout, deploy a baseline and secure a Nano-capable machine plus a fallback device or profile. |
| Nov 30, 1 p.m. | Developer | Capture real device and cloud responses. Finish patient-share extraction and the sample PDF. |
| Nov 30, 4 p.m. | Developer and testers | Deploy the candidate, run the acceptance checks below, and observe first-time users on the mobile flow. |
| Nov 30, 6 p.m. | Release owner | Fix the highest-impact failure, freeze the commit, and retest both routes and PDF export on its HTTPS URL. |
| Nov 30, 9 p.m. | Demo owner | Publish the English or English-subtitled video, verify playback signed out, and finish the write-up. |
| Nov 30, 10:30 p.m. | Submitter | Submit to the correct event, verify the receipt and links, and record the entry URL. |

**If time slips:** protect the Firebase runtime, free judge access, licensed public source, video, and submission receipt first. Reduce the usability study or defer extra polish. If hosting is delayed, provide a functioning demo or test build with reproducible instructions. If Nano fails on one machine, switch to the reserved supported device while time remains. Describe only the runs actually observed. [Submission requirements](https://firebasehybridaihackathon.devpost.com/rules)

## 1. Establish the release and prove Firebase works

- [ ] Confirm eligibility, team membership, project dates, and access to the intended Devpost, GitHub, Firebase, and YouTube accounts. Join the event and save a draft. [Competition page](https://firebasehybridaihackathon.devpost.com/)
- [ ] Create a release branch from the current remote default branch. Compare it with the working folder. Bring across the intended UI, upload code, OCR asset preparation, lockfile, tests, and documentation. Review the diff. Exclude local environment files, credentials, debug tokens, real bills, generated dependencies, and the nested checkout.
- [ ] Configure one Firebase project and registered Web App. Enable Firebase AI Logic with the backend used in code. Register the deployed hostname for reCAPTCHA Enterprise and configure App Check. Supply the web configuration at build time through the host. Use a registered debug token only for localhost. [Marrow’s Firebase setup guide](FIREBASE_SETUP.md)
- [ ] Deploy the Next.js app, pricing API, and same-origin OCR assets. For Firebase App Hosting, confirm project-owner approval for its billing plan. Open the HTTPS URL in a fresh Chrome profile and exercise the example, upload and PDF export. Provide separate hardware instructions for reproducing Nano. [Firebase App Hosting](https://firebase.google.com/docs/app-hosting/get-started)
- [ ] Prepare a supported Chrome machine and complete the device model download. Read a synthetic scan through `ONLY_ON_DEVICE`. Run its explanation through `PREFER_ON_DEVICE` and capture the SDK-reported device source. In the second environment, obtain a cloud explanation through the **same** preferred-device operation. Test the explicit `ONLY_IN_CLOUD` wording button separately. [Hybrid router](src/lib/ai/hybrid-router.ts) · [Firebase web setup](https://firebase.google.com/docs/ai-logic/hybrid/web/get-started)
- [ ] Confirm App Check enforcement for Firebase AI Logic and a successful protected request. Inspect verified-request metrics or accepted-request evidence. The UI currently sets its active flag during client initialization. Keep tokens out of the recording. If showcasing Remote Config, verify that the displayed threshold came from a published remote value. [Firebase client](src/lib/firebase/client.ts)

**Keep the evidence:** deployed URL, commit, Chrome version and device per run, observed sources, structured request preview, and App Check verification. Record a short clip as soon as each route succeeds.

## 2. Make the example reproducible from an upload

The example contains line-level patient shares. In the parser test, two MRI rows with a single $980 price were read with unknown shares. When each row contained both “Billed $980” and “Your share $490,” both were omitted. The Nano extraction instructions also omit the patient-share field. [Scan parser](src/lib/parsers/text-json.ts) · [Extraction instructions](src/lib/ai/hybrid-router.ts) · [Savings calculation](src/components/BillReview.tsx)

- [ ] Recognize explicitly labeled billed and patient-responsibility amounts in scanned text and selectable PDFs. Request optional per-line patient share and statement-level responsibility from Nano when printed. Preserve explicit zero, currency, date, service code, and repeat modifiers. Leave ambiguous amounts unknown. Keep the statement balance distinct from a line-level share.
- [ ] Offer **Download sample bill** next to the combined example. Use one wholly synthetic statement with traceable line numbers. Keep the MRI, ER, lab and denial details consistent across file, example, chart and letter. Use the variants below for testing.
- [ ] Add regression checks for labeled amounts, missing or zero shares, ambiguous columns, credits, inconsistent totals, and legitimate repeats. Run both selectable and image-only PDFs through the normal upload button.

| Test | Pass condition |
|---|---|
| Two $980 MRI charges, each assigning $490 to the patient | The result identifies both lines and shows $490 conditional on provider confirmation. The letter cites the correct lines. |
| Same duplicate with the patient share removed | The repeat is flagged. The app explains why the patient’s savings cannot be estimated. |
| Second MRI has a supported repeat-procedure modifier | The pair creates no duplicate-savings estimate. Other findings have independent evidence. |
| Unknown currency, unclear columns or truncated scan | The review identifies the limitation and suppresses unsupported estimates. |
| Optional AI explanation fails | The finding, evidence, local draft and PDF still work. Each operation displays its actual processing status. |

## 3. Put the evidence and action together

- [ ] Lead the combined review with **“Your bill lists the same knee MRI twice.”** Show the $490 conditional estimate, matching line numbers, and **Review billing office message** together at phone width. For other bills, use the actual lead finding and recipient.
- [ ] Put the generated explanation beside the finding. Label the operations separately, for example **“Bill read on this device”** and **“Explanation generated online with personal details removed.”** Derive inference labels from the SDK response. Give OCR, rules-only and unknown results accurate labels. Keep technical evidence and the request preview under the disclosures.
- [ ] Check the editable draft, email handoff and PDF. Edits, amounts, recipient and cited lines must agree. The patient chooses whether to send or file. Describe that handoff accurately in the pitch.
- [ ] Preserve manual country selection and disclose coverage for the actual service. Describe the references as **dated published benchmarks**. The current pricing endpoint checks source reachability and returns saved releases. A benchmark difference alone cannot establish what the patient could recover. [Pricing endpoint](src/app/api/schedules/%5Bcountry%5D/route.ts)

## 4. Test the release and measure impact

- [ ] Run the following from a clean checkout of the submission commit. Verify that the build produces the English OCR assets, then smoke-test the hosted deployment.

```sh
npm ci
npm run typecheck
npm run lint
npm test
npm run check:compliance
npm run build
```

- [ ] Test a phone viewport and desktop, keyboard navigation, a fresh-profile first upload, the built-in example, an unreadable scan, country correction, and the edited letter. Open the downloaded PDF and compare it with the source bill.
- [ ] Put a synthetic identifier in a test bill. Inspect the actual cloud-capable request or test its serialized contents. Confirm raw images, bill text and identifying fields stay local. Failed raw extraction must never retry in the cloud. Verify optional policy wording with synthetic text. [Existing privacy regression tests](src/lib/ai/__tests__/hybrid-router.test.ts)
- [ ] Give five first-time users the sample PDF. Say only **“You think this bill may be wrong. Show me what you would do.”** Time each person from the homepage to a reviewable message. Ask which lines they would question, whom they would contact, and when their balance could change.
- [ ] Record device, unaided completion, elapsed time, understanding of the condition, and where someone got stuck. Proposed target: four of five finish unaided within 90 seconds. Report the actual numerator, denominator and median time among finishers. Make one change based on observation and state whether it was retested. Keep synthetic potential savings separate from observed user outcomes.

## 5. Record the public demo

Aim for **2 minutes 55 seconds**. Record the release commit with synthetic documents, legible browser zoom, and English narration or English subtitles. Judges may evaluate the entry from its materials alone. Publish the demonstration publicly on YouTube and verify playback while signed out. [Video rules](https://firebasehybridaihackathon.devpost.com/rules)

| Time | Picture and narration |
|---|---|
| 0:00–0:20 | Show the two $980 MRI lines. Ask “If one was billed twice, how much of it is actually yours?” Reveal the printed $490 share and the condition for a correction. |
| 0:20–0:55 | Upload the downloadable bill in supported Chrome. Show extraction, the actual device result, and the matching lines. |
| 0:55–1:35 | Use the second profile on the same release. Show the successful cloud explanation and the billing facts in its request. Explain why the original stays local. |
| 1:35–2:00 | Show the missing-share variant. Marrow flags the duplicate and leaves the estimate unknown. |
| 2:00–2:35 | Edit the billing-office message, open the downloaded PDF, and point to the cited lines. |
| 2:35–2:55 | Give the observed usability result if available. End with the demo and repo links. |

Capture three stills for Devpost: the finding with its evidence, the two genuine processing results, and the editable letter. Check readability at thumbnail size.

## 6. Complete Devpost and verify the receipt

- [ ] **Project page.** Use **Marrow** and **“Make sense of your medical bill.”** Open with the patient’s problem, two MRI lines, and possible $490 correction. Describe private extraction, rules, Firebase explanations, and the editable letter. Add the actual usability result, a limitation, technologies used, screenshots and relevant links. Revise the [submission draft](devpost-submission.md).
- [ ] **Technology answer.** State which operation calls Firebase AI Logic, which mode it requests, what can leave the device, and what happens when Nano is unavailable. Link the runtime source at the submitted commit. Describe App Check and Remote Config according to what was verified.
- [ ] **Form fields.** Enter submitter type, residence, applicable organization, actual project start date, and whether the project existed before November 11, 2026. Select **Web (Chrome)**. Add every participating teammate. The submitter reviews the official eligibility questions and makes the required attestations.
- [ ] **Original work.** State what was built during the event. For a pre-existing app, describe its previous value and the significant changes made during the contest. Disclose applicable pre-existing work, third-party assets, datasets and licenses. Check redistribution rights for the sample and any included rate excerpts. Describe the development tools accurately.
- [ ] **Judge access.** Add the public release, direct MIT license link, publicly visible YouTube video and working demo or test build. A hosted URL is encouraged. Provide any necessary judge credentials through the designated private field. Exclude production keys, cloud secrets, debug tokens and real patient information from the repository, entry and recording. [Repository](https://github.com/Lakshya1901/marrow) · [License](https://github.com/Lakshya1901/marrow/blob/main/LICENSE)
- [ ] **Testing instructions.** Use the final control labels to walk judges through downloading the synthetic bill, uploading it, inspecting the two lines and patient share, checking the explanation source, then editing and exporting the letter. Include Nano prerequisites and the video timestamp. Verify the walkthrough in a fresh browser profile.
- [ ] **Release consistency.** Replace pending links and the old commit in the draft and README. Put the live URL in GitHub About. Open the sample, license, video and demo signed out. Verify the deployed build matches the recording and public commit.
- [ ] **Submit.** Review all answers on the event form, submit before the team target, then reopen the event entry and confirm **Submitted**. Save the URL and receipt time. Saving a portfolio draft still leaves the event submission step open. [Event page](https://firebasehybridaihackathon.devpost.com/)
- [ ] **Through judging.** Keep the submitted version, free test access, model quota, deployment and video available through **December 16 at 2 p.m. Pacific / December 17 at 3:30 a.m. IST**. Preserve the commit and recording. Follow the organizer’s rules for any post-deadline changes. [Official rules](https://firebasehybridaihackathon.devpost.com/rules)

### Fill in at handoff

| Evidence | Final value |
|---|---|
| Release commit permalink | Pending |
| Public HTTPS demo or functioning test build | Pending |
| Downloadable synthetic bill | Pending |
| Device run, cloud fallback, and App Check evidence | Pending |
| Usability result, sample size, and observed limitation | Pending |
| Public YouTube URL and duration | Pending |
| Devpost event entry URL, submitted status, and receipt time | Pending |
