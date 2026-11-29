# Marrow — Product Steering

## Who opens Marrow

“I think something on this bill is wrong. What should I ask?” Marrow helps patients and caregivers find the relevant charge, understand the evidence and leave with words they can use. The primary action is **Check my bill**. A free, clearly labeled example lets someone see the value before sharing a document. For #BuildHybridAI, measure adoption by whether a first-time user can identify the issue and take the next step without coaching.

## The Problem
- Patients need to check the amounts and reasons on a bill before they can write a specific appeal. Marrow brings the rules and reference data used in claim review into a tool patients can run locally.
- Remittance and claim formats (such as EDI X12 835/837 and CARC/RARC denial codes) are opaque to ordinary patients trying to dispute overcharges or wrongful denials.

## Core Differentiators
1. **Deterministic Forensic Billing Engine (Zero Hallucinated Math):** All charge totals, CMS benchmark ratios, overcharge calculations, NCCI unbundling checks, duplicate-CPT detection, ER acuity checks, and CARC/policy cross-checks run in pure, tested TypeScript backed by seeded public datasets and verified with `fast-check` property-based tests. AI explains flags and drafts escalation packets; it never computes billing math.
2. **On-device privacy.** Chrome processes raw bill images and text locally using Gemini Nano through Firebase AI Logic. A side-by-side diff shows what the scrubber removed. A separate check at dispatch admits only validated billing evidence and identifier-free policy clauses to either cloud-capable route.
3. **3-Packet Patient-Defense Escalation:** One-click export (PDF + Markdown) of structured, citation-backed defense packets:
   - Insurer Internal Appeal Letter
   - Hospital Billing Dispute Letter
   - State Insurance Commissioner Complaint Packet
4. **Native Legacy EDI X12 & MCP Ecosystem (Phase 2):** Deterministic EDI X12 835/837 parser and round-trip serializer paired with a local CMS/NCCI/CARC MCP server in `.kiro/settings/mcp.json`.

## Execution Roadmap

The active milestone is the free [#BuildHybridAI Chrome entry](https://firebasehybridaihackathon.devpost.com/rules). Show a patient finding and questioning a specific charge, then demonstrate both real Firebase inference paths. Kiroween remains a later milestone. The [release plan](../specs/marrow-platform/tasks.md) defines the order and success measures.

### Phase 1 — Hybrid AI Web App for Chrome (Ship First)
- Next.js (App Router) + TypeScript + Tailwind CSS + shadcn/ui running locally on `http://localhost:3000`.
- **100% Firebase AI Logic** (`firebase` JS SDK v13+ `firebase/ai`) with:
  - Feature A (`ONLY_ON_DEVICE`): Multimodal single-turn bill image/text extraction & PII verification.
  - Feature B (`PREFER_ON_DEVICE`): Instant line-item triage & plain-English flag explanations (`gemini-3.5-flash-lite` cloud fallback on unsupported browsers, strictly PII-redacted input).
  - Feature C (`ONLY_IN_CLOUD`): Deep policy cross-check & formal 3-packet drafting (`gemini-3.5-flash-lite`, strictly PII-redacted structured audit JSON + policy clauses).
  - Firebase App Check (`ReCaptchaEnterpriseProvider` + localhost `FIREBASE_APPCHECK_DEBUG_TOKEN`), optional Remote Config threshold tuning, contextual **Enable private reading** button for the required user gesture with progress, and live **Inference Route Badge** (`ON_DEVICE` vs `IN_CLOUD`) read from `result.response.inferenceSource`.
- The dashboard detects where care was delivered and shows an editable “Country of care” field. Patients can search every ISO-listed country and territory by name, alias or code. Each option shows its pricing coverage, including regional limits. Selection loads the applicable official schedule automatically. “Bill review only” keeps the original amounts visible wherever pricing is unavailable.
- For U.S. claims, five deterministic checks use published Medicare rates, NCCI pairs, adjustment codes and policy clauses. The online app refreshes public pricing data. A dated local copy supports offline audits. Each priced line links to the release used for its service date.
- Zero-PII local redactor (`src/lib/privacy/redactor.ts`) with side-by-side **PII Redaction Diff**.
- **Try an example** opens a single synthetic bill covering a repeated MRI charge, an emergency-room billing level, overlapping bloodwork and an imaging denial. The charge chart also appears for uploaded bills.
- Custom upload supporting JPEG/PNG bill photos, PDF/TXT bills, and JSON claims, with optional coverage details when they could change an insurance finding.
- Keep the existing high-contrast Marrow palette. Put one finding, its evidence and a question to ask ahead of the detailed billing table. Reserve emphasis for the patient’s next action.
- Offer one recommended letter. Keep alternate recipients and formats available on request.

### Phase 2 — Kiroween Frankenstein Expansion
- Native deterministic **EDI X12 835 / 837 parser + round-trip serializer** (`src/lib/parsers/`) with `.edi`/`.x12` upload support in the UI.
- Local **CMS/NCCI/CARC MCP server** (`mcp-server/`) registered in `.kiro/settings/mcp.json`.
- Full **`fast-check` property-based test suite** verifying 5 formal mathematical and round-trip invariants.
- **`.kiro/hooks/`** save-time automations for tests, PII-fixture scanning, and non-Firebase AI import enforcement.

## Users & Safety
Primary users are patients, caregivers, and patient advocates reviewing medical bills and insurer explanations of benefits (EOBs/ERAs). Every screen and packet maintains neutral, objective forensic language and displays a persistent medical/legal disclaimer. All bundled sample data is 100% synthetic.
