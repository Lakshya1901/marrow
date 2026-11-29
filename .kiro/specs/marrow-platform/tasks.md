# Marrow Platform — Implementation Tasks

## Current release plan · #BuildHybridAI for Chrome

**Who this is for.** Someone opens a medical bill, suspects something is wrong, and wants to know what to say when they call. The first useful outcome is a question they can use today. For this hackathon, adoption means getting someone from their first visit to that outcome for free. Use an example or a real bill without signing up.

### What the original dashboard asked of a patient

The original home route opened `ForensicDashboard` with the ER sample already selected. The header showed Nano readiness, model setup and Firebase configuration. Intake offered four named audit cases and two X12 transactions. The results started on line items. Explanations and drafting had separate controls. The patient had to interpret a risk score and choose a packet before knowing whom to contact. Keep the working parsers, country picker, rules, privacy checks and exporters. Change when and how people encounter them.

### Build in this order

- [x] **1. Start with the person's own bill.** In `ForensicDashboard.tsx`, open on an empty state. Use “Something on your medical bill look wrong?” with **Check my bill** and a quiet **Try an example**. Accept a photo or PDF from that action and continue recognizing other supported files automatically. The example opens one synthetic statement with a repeated MRI charge, overlapping lab tests, a high-level ER charge and an insurance denial. Move X12 demos and environment settings out of this journey. **Check:** a first-time visitor can upload or reach the example result without choosing a format, country, model, plan or policy.
- [ ] **2. Run the checks behind the scenes.** Connect intake, local extraction, redaction, country detection, rate matching and audit into one flow. Show useful progress in ordinary words. Follow the decision table in `design.md`. Keep corrections reachable. If private reading needs a model download, offer a contextual button that triggers it directly from the click. If the device cannot read a photo, offer a text-based bill or the example. **Check:** exercise a known country, ambiguous country, unsupported tariff, offline device and failed replacement upload. Skipping a detail yields a partial review. A late response cannot restore the previous bill or its letter.
- [x] **3. Lead with the question worth asking.** Show one supported finding, the matching bill lines and an action. Rank a concrete repeated charge above a less conclusive benchmark or diagnosis clue. Keep the rest under “See other findings” and “How we checked.” For the example: show the two $980 knee MRI charges and the $490 patient share on the possible repeat. Then ask the billing office to check the two lines and confirm the amount due. Use the actual bill values and currency. When the check is incomplete, say what was read. When it finds nothing, say what was checked. **Check:** a patient can distinguish the charge in question from what they owe, and can tell when a price comparison was unavailable.
- [x] **4. Make the next step usable immediately.** Offer **Copy my question** and then a letter preview with the recommended recipient. For a repeated charge, start with the provider's billing office. For a payer denial, ask the insurer for the reason or a review using the evidence available. Keep verified regulator routes and alternative export formats under “Other options.” Default to PDF when the user chooses to download. **Check:** copy and download contain the same facts as the screen. A local draft works without AI. The patient controls any external contact.
- [ ] **5. Prove privacy and hybrid inference before the demo.** In `hybrid-router.ts`, validate the complete outbound evidence after flags and clauses are assembled. Check actual SDK response metadata for each result, including extraction. Surface unknown metadata as unknown. In the schedule API, distinguish a reachable source from newly ingested rate values. Use a dated snapshot label until a changed release is actually parsed and verified. **Check:** use a synthetic identifier in each outbound input path, catch it before either cloud-capable dispatch, and confirm raw-photo failure makes zero cloud calls. Show an actual device explanation and an actual redacted cloud fallback on the Chrome build with App Check. Keep all patient-facing actions useful when AI is unavailable.
- [ ] **6. Test adoption and prepare the entry.** Give five first-time non-specialists the sample with a simple prompt: “You think this bill may be wrong. Show me what you'd do.” Proposed target: four of five can find the repeated charge, name whom to contact and copy a useful question within 90 seconds, unaided. Count starts, completions, time and where someone stopped during observed tests with synthetic bills. Record no bill contents. Check mobile layout, keyboard order and screen-reader status messages. Run the existing build, typecheck, Vitest and compliance checks, then test the hosted HTTPS URL in a fresh Chrome profile. **Deliver:** free working demo, public licensed repo with setup and runtime Firebase calls, English Devpost description covering changes made during the event, and a public English or subtitled YouTube demo under three minutes. Show the patient's outcome first, then the two observed inference paths. Publish or submit only with the owner's authorization.

**Release priority.** Ship the upload/example → finding → question journey first. The free hackathon build has no account, checkout or lead form. Country coverage expansion, additional platforms and the Kiroween submission can resume after the Chrome entry. Keep the existing Phase 2 work available to developers.

### Release status

- The patient flow passed a desktop and mobile-width Chrome smoke test with synthetic data. It covered the example, clipboard, a PDF letter, country override, a local itemized PDF with a dated rate, and replacement with an unreadable file.
- Privacy regression tests exercise both cloud-capable payloads and verify that a failed raw extraction has no cloud retry. The pricing endpoint returns dated snapshots. Importing newer releases upstream remains open.
- Live on-device and cloud inference still need a configured Firebase project and App Check. The five-person test, hosting, public licensed repository, demo recording and Devpost submission remain open.

### Devpost description draft

Marrow helps people who think something on a medical bill looks wrong. Upload an itemized bill or try an example. Marrow points to the charge worth asking about and gives you a question to copy or a letter to review. In the example, two $980 charges for one knee MRI lead to one question for the billing office.

The Chrome revision replaces the technical dashboard with this patient flow. It reads supported bill files on the device and uses deterministic rules to find possible discrepancies. For explanations, Firebase AI Logic can use Gemini Nano on Chrome or fall back to the cloud using selected billing facts after personal details are removed. The user can review sources and see where an explanation ran.

### Demo recording outline

1. **0:00–0:35.** Open Marrow, choose the example, point to the two charges, then copy the question.
2. **0:35–1:15.** Open the letter and show the billing office, editable message and PDF.
3. **1:15–2:30.** With real App Check enabled, show a synthetic upload read on the supported Chrome device. Then load the same example on a device without the local model. Show the observed processing labels and what the online request contains.
4. **2:30–2:55.** Show the published sources for a dated benchmark and direct judges to the hosted demo and setup guide.

## Previous implementation checklist

The checked items below record Antigravity's build history. The current checklist above tracks the Chrome release.

- [x] **1. Project Bootstrap & Environment Configuration**
  - Initialize Next.js App Router + TypeScript strict mode + Tailwind CSS + Vitest + `fast-check`
  - Configure `.env.example` and `.gitignore` (keeping `.kiro/` version-controlled)
- [x] **2. Kiro Specs, Hooks & MCP Configuration**
  - Author `design.md`, `tasks.md`, `.kiro/settings/mcp.json`, and `.kiro/hooks/marrow-save-guards.json`
- [x] **3. Sourced Pricing Datasets & Synthetic Fixtures**
  - Curate sourced `cms-mpfs.json` (49 active CPT codes from CMS `RVU26D`), `cms-clfs.json` (26 lab CPT codes from CMS `26CLABQ4`), `ncci-pairs.json` (18 pairs), `carc-rarc.json` (18 codes), `sample-policies.json` (4 clauses)
  - Verify official international pricing release snapshots (`verified-intl-schedules.json`: Australia `MBS-XML-20261101`, Canada Ontario `OHIP-FSM-2026-11-09`, Singapore `MOH-FB-2026-06`)
  - Create 4 one-click synthetic sample cases + Phase 2 synthetic EDI X12 835/837 fixtures
- [x] **4. Core Libraries (Privacy, Country Picker, Parsers, Audit Engine)**
  - Implement ISO 3166-1 alpha-2 country catalog (all 249 assigned entries) + on-device facility detector
  - Implement Zero-PII redactor, `RedactionDiff`, and pre-cloud payload validator
  - Implement TXT, JSON, client PDF text/page parser, and EDI X12 835/837 parser + serializer
  - Implement pure TypeScript Rules 1–5 deterministic audit engine (integer minor units, zero double-counting)
- [x] **5. Firebase AI Logic, Packet Exporters & MCP Server**
  - Implement `src/lib/firebase/client.ts` (App Check, Remote Config, graceful unconfigured fallback)
  - Implement `src/lib/ai/hybrid-router.ts` (Routes A/B/C, Chrome Prompt API readiness/download monitor, `inferenceSource`)
  - Implement 3-packet Markdown + `jspdf` PDF generators with country-aware regulator routing
  - Implement stdio MCP server in `mcp-server/index.mjs`
- [x] **6. Medical Forensic X-Ray Dashboard UI**
  - Build obsidian/charcoal (`#090B0E`) Forensic X-Ray interface with bone-white typography, cyan/amber/crimson accents, Country of Care searchable picker, 4 sample case triggers, multi-format dropzone, PII Redaction Diff viewer, expandable Audit Flags, AI Triage/Draft panels with Inference Route Badges, and 3-packet downloads + persistent disclaimer
- [x] **7. Verification & Property-Based Testing**
  - Verify `npm run build`, `npx tsc --noEmit`, `npx vitest run` (P1–P5), compliance check, MCP server, and live browser verification on `http://localhost:3000`
