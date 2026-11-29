# Marrow Platform — Technical Design Specification

- **Spec:** `.kiro/specs/marrow-platform/requirements.md`
- **Status:** Patient experience revision proposed for the Chrome release

---

## Patient flow for the Chrome release

Use one main action per stage. Keep the warm-parchment palette, Georgia headings and single hairline section rules. Make the combined example prominent and list the four standalone cases under “More examples”. On a phone the matching lines, question and copy action should read in order. On desktop keep this same sequence. Keep bill details, redaction diff, benchmark citations, model identity and diagnostics accessible on demand. Beside AI text, translate the observed route into “On this device” or “Online with personal details removed.” Explain that redacted details may go online before a cloud-capable action.

| Decision | What Marrow does automatically | When the patient has a choice |
| --- | --- | --- |
| Read the bill | Recognize the file and use local parsing or supported on-device extraction. Surface genuine download progress when needed. | Choose a file. Ask for a click to enable private reading only when required. A failed upload replaces the old result with recovery for the current bill. |
| Find where care took place | Use an explicit facility country or reliable facility address. Match region and scheme only with evidence. Shared abbreviations such as WA alone are ambiguous. | Show “Care in [country] · Change”. Ask “Where did you receive care?” only if it would unlock a useful comparison. Allow “I'm not sure” and continue. Retain the full searchable picker. |
| Choose a fair comparison | Select the release, service date, currency, units and compatible tariff locally. Expose date and source with the comparison. | Ask one plain question only when a missing fact would change a result. An unknown scheme or an incompatible rate leaves that comparison open. |
| Interpret insurance | Extract relevant facts from supplied material. Use sample policies only in labeled examples. Free text alone cannot establish a coverage contradiction. | If necessary, invite the person to add the relevant coverage paragraph or continue with a question for the insurer. |
| Explain the finding | Present deterministic facts immediately. Use Firebase hybrid inference for a plain-language explanation when the privacy check passes. The SDK controls routing. | Provide the privacy note and access to the local before/after view. Keep the basic finding usable on every device. |
| Pick the next step | Suggest a specific question and recipient from the strongest finding. Default the letter to that recipient and the download to PDF. | Let the person copy the question, review or change the letter, choose another applicable recipient or format, and decide whether to send it themselves. |

## 1. Architecture & Module Boundaries

Marrow separates deterministic computation, privacy enforcement, data normalization, AI routing, and UI presentation into isolated layers:

1. **Domain Types (`src/types/marrow.ts`)**
   - `ClaimDocument`: canonical normalized billing model supporting integer minor units (`amountCents`), `currency` (ISO 4217), `countryCode` (ISO 3166-1 alpha-2), `countryResolution` (`detected`, `manual`, `ambiguous`, `unselected`), facility metadata, line items (`cptCode`, `modifiers`, `units`, `billedMinor`, `serviceDate`, `diagnosisCodes`, `carcCodes`, `rarcCodes`, `setting`), and optional `x12Meta` for lossless EDI round-tripping.
   - `RedactionDiff` & `RedactedAuditPayload`: strict pre-cloud DTO guaranteeing zero patient PII leaves the browser.
   - `PricingScheduleSnapshot` & `CountryCoverageEntry`: versioned pricing schedules keyed by `(countryCode, scheduleId, releaseId)` with official source URL, effective period, locality/setting rules, and verification status.
   - `AuditReport`: deterministic findings across Rules 1–5, deduplicated per-line and total discrepancy in integer minor units, monotonic risk score (0–100), and country/schedule provenance.

2. **Privacy Shield (`src/lib/privacy/redactor.ts`)**
   - Strips patient names, DOBs, SSNs, phone numbers, email addresses, street/mailing addresses, Member/Policy/Account/MRN identifiers via both structured field scrubbing and deterministic regex passes.
   - Preserves 100% of CPT, HCPCS, ICD-10, CARC, RARC, modifier codes, and monetary values.
   - Outputs `RedactionDiff` (before/after field + pattern entries) for local inspection only.
   - `validatePreCloudPayload()` enforces an allowlist schema for Route B and Route C dispatches, blocking unknown fields, unresolved identifiers, or unredacted bill prose before `firebase/ai` is invoked.

3. **Country Resolution & Multi-Country Pricing (`src/lib/pricing/`)**
   - `countries.ts`: Complete catalog of all 249 officially assigned ISO 3166-1 alpha-2 countries and territories with aliases (`USA`, `UK`, etc.), accent/case-insensitive search normalization, and coverage status.
   - `country-detector.ts`: On-device facility country resolver using explicit service-country fields or unambiguous treating-facility addresses only (never patient home address, insurer mailing address, browser locale, or currency symbol alone).
   - `schedule-registry.ts` + Next.js server refresh routes (`src/app/api/schedules/[country]/route.ts`): Fetches/validates official public releases online without transmitting any patient or bill data; falls back to validated bundled U.S. snapshots (`cms-mpfs.json`, `cms-clfs.json`) when offline or unreachable. Non-U.S. schedules are marked active only when backed by a verified fetched release and unit-compatible line comparison; otherwise lines remain unbenchmarked or "Bill review only".

4. **Deterministic Billing Audit Engine (`src/lib/audit/`)**
   - Pure TypeScript, zero network I/O, zero Firebase/AI imports, integer minor-unit arithmetic (`BigInt` / safe integer cents).
   - **Rule 1:** Duplicate / phantom charges (`(cptCode, serviceDate)` without modifier `59`, `76`, or `91`).
   - **Rule 2:** Country-matched benchmark price spike (`billedMinor > multiplier * benchmarkMinor`, default multiplier `3.0`).
   - **Rule 3:** CMS NCCI PTP unbundling pairs on same `serviceDate` without override modifier (`59`, `XE`, `XS`, `XP`, `XU`).
   - **Rule 4:** ER E&M acuity mismatch (`99284`, `99285` paired exclusively with low-acuity ICD-10 codes, or flags missing diagnosis evidence before concluding).
   - **Rule 5:** Contradictory / wrongful CARC denial cross-checked against ICD-10 and identifier-free policy clause rules.
   - Deduplicates overlapping per-line monetary discrepancies so the same minor units are never double-counted in `totalPotentialDiscrepancyMinor`.

5. **Firebase Initialization & Hybrid AI Router (`src/lib/firebase/client.ts`, `src/lib/ai/hybrid-router.ts`)**
   - `firebase/app`, `firebase/app-check` (`ReCaptchaEnterpriseProvider` + `FIREBASE_APPCHECK_DEBUG_TOKEN` localhost support), `firebase/remote-config` (`cms_overcharge_multiplier`), and `firebase/ai` (`getAI`, `getGenerativeModel`, `GoogleAIBackend`, `InferenceMode`) exclusively.
   - Route A (`ONLY_ON_DEVICE`): raw bill image/text extraction, 6,000-token chunk guard, no silent cloud fallback.
   - Route B (`PREFER_ON_DEVICE`, cloud fallback `gemini-3.5-flash-lite`): redacted structured triage & plain-English flag explanations.
   - Route C (`ONLY_IN_CLOUD`, `gemini-3.5-flash-lite`): redacted audit evidence + identifier-free policy cross-check & packet prose drafting.
   - Captures the SDK response source for the processing badge and renders App Check, the active Remote Config threshold and Gemini Nano readiness under “How we checked”. The privacy panel previews the validated, serialized JSON shared by the AI routes. A HEAD request checks official pricing source reachability. All audit math uses the dated rate snapshot.

6. **Parsers & EDI X12 835 / 837 Engine (`src/lib/parsers/`)**
   - TXT, JSON, client-side PDF (`pdfjs-dist`), and native deterministic EDI X12 835/837 parser + canonical serializer (`x12.ts`) preserving delimiters (`*`, `:`, `~`) and achieving structural and semantic round-trip equivalence.

7. **3-Packet Exporters (`src/lib/packets/`)**
   - Generates Markdown and `jspdf` PDF downloads for Insurer Internal Appeal, Hospital Billing Dispute, and State Insurance Commissioner Complaint (marking non-U.S. regulator routing unavailable unless jurisdiction-verified). Every export embeds the non-dismissable medical/legal disclaimer.

8. **Local MCP Server (`mcp-server/index.mjs`)**
   - Stdio MCP server exposing `lookup_cms_rate`, `check_ncci_unbundling`, `lookup_carc_rarc`, and `list_pricing_schedules` backed directly by `src/data/`.
