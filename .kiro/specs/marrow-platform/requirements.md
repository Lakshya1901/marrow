# Marrow Platform — Master Requirements Specification

- **Format:** EARS (Easy Approach to Requirements Syntax)
- **Workspace Spec:** `.kiro/specs/marrow-platform/requirements.md`
- **Status:** Draft for Approval (Phase 1 Hybrid AI MVP + Phase 2 Kiroween Expansion)

---

## Phase 1 — Hybrid AI Chrome Web App

### REQ-01: Local-First Bootstrap & Graceful Unconfigured Startup
1. **WHEN** a developer runs `npm install && npm run dev`, **THE SYSTEM SHALL** start the Next.js App Router application on `http://localhost:3000` without requiring any cloud server deployment.
2. **WHILE** `NEXT_PUBLIC_FIREBASE_*` environment variables are missing or incomplete, **THE SYSTEM SHALL** make setup details available in developer diagnostics and explain any affected patient action in plain language and keep the deterministic audit engine, 4 synthetic sample cases, PII redactor, local file parsing, dashboard, and PDF/Markdown packet exports fully operational without throwing unhandled runtime errors.
3. **THE SYSTEM SHALL** provide a clean `.env.example` documenting `NEXT_PUBLIC_FIREBASE_*` config variables, `NEXT_PUBLIC_RECAPTCHA_ENTERPRISE_SITE_KEY` / `NEXT_PUBLIC_FIREBASE_APPCHECK_DEBUG_TOKEN`, and optional Firebase Remote Config threshold parameters.
4. **WHEN** Phase 1 ships, **THE SYSTEM SHALL** expose a public HTTPS demo where a judge can open a synthetic case, inspect its sourced Medicare benchmark and download a packet without installing the project.

### REQ-02: Firebase Initialization, App Check & Optional Remote Config
1. **WHEN** valid `NEXT_PUBLIC_FIREBASE_*` configuration is present, **THE SYSTEM SHALL** initialize Firebase via `initializeApp` in `src/lib/firebase/client.ts` and activate Firebase App Check using `ReCaptchaEnterpriseProvider` for production builds.
2. **WHEN** running on `localhost` with debug App Check enabled, **THE SYSTEM SHALL** support `self.FIREBASE_APPCHECK_DEBUG_TOKEN` so Firebase AI Logic and Remote Config requests succeed locally without interactive ReCaptcha challenges.
3. **IF** Firebase Remote Config is configured and reachable, **THE SYSTEM SHALL** fetch the optional CMS overcharge multiplier threshold parameter (e.g., `cms_overcharge_multiplier`, defaulting safely to `3.0` when unavailable).

### REQ-03: Strictly Firebase AI Logic Runtime Policy
1. **THE SYSTEM SHALL** route every generative AI call in production runtime code (`src/`) exclusively through `firebase/ai` (`getAI`, `getGenerativeModel`, `GoogleAIBackend`, `InferenceMode`).
2. **THE SYSTEM SHALL NOT** import, reference, or invoke OpenAI, Anthropic, standalone Gemini SDKs (`@google/generative-ai`, `@google/genai`), raw external LLM REST APIs, or mock AI providers anywhere in production `src/` code.

### REQ-04: Chrome On-Device Model Preparation (User Gesture)
1. **WHEN** a bill needs an on-device reader download and the user clicks **Prepare private device reader (Gemini Nano)**, **THE SYSTEM SHALL** invoke Chrome's Prompt API (`LanguageModel.availability()` and `LanguageModel.create({ monitor })`) to check readiness and trigger model download if needed.
2. **WHILE** the on-device Gemini Nano model is downloading, **THE SYSTEM SHALL** display live download progress percentage and readiness state (`available`, `downloadable`, `downloading`, `unavailable`).
3. **IF** Gemini Nano is unavailable on the current browser or device, **THE SYSTEM SHALL** display clear guidance (e.g., Chrome version/flag requirements and safe alternatives such as JSON/TXT deterministic import) and SHALL NOT bypass `ONLY_ON_DEVICE` protections.

### REQ-05: Feature A — On-Device Raw Bill Extraction & PII Verification (`InferenceMode.ONLY_ON_DEVICE`)
1. **WHEN** a user submits a raw bill photo (JPEG/PNG), locally extracted PDF content, or raw unredacted bill text for AI extraction, **THE SYSTEM SHALL** invoke `firebase/ai` in `src/lib/ai/hybrid-router.ts` using `InferenceMode.ONLY_ON_DEVICE` with single-turn `generateContent()`, inline base64 data (never URLs) for images or chunked/truncated local text enforcing Chrome's 6,000-token on-device input guard, and `responseMimeType: "application/json"`.
2. **WHEN** a PDF file is uploaded, **THE SYSTEM SHALL** extract text or render page images strictly inside the browser before local Feature A dispatch so raw PDF bytes never leave the user's device.
3. **IF** `InferenceMode.ONLY_ON_DEVICE` fails or Gemini Nano is not ready, **THE SYSTEM SHALL NOT** silently catch the error or fall back to cloud inference; instead, **THE SYSTEM SHALL** keep all raw patient data strictly on-device and display an explicit status message to the user.
4. **WHEN** Feature A returns extracted claim JSON, **THE SYSTEM SHALL** immediately pass it through `src/lib/privacy/redactor.ts` before displaying or allowing downstream cloud-capable AI processing.
5. **IF** an input exceeds the local request budget, **THE SYSTEM SHALL** split it into bounded local requests or identify omitted pages or lines and label the extraction incomplete before reporting totals.

### REQ-06: Feature B — Line-Item Triage & Plain-English Flag Explanations (`InferenceMode.PREFER_ON_DEVICE`)
1. **WHEN** the user initiates a bill check after the privacy notice and deterministic audit flags are ready, **THE SYSTEM SHALL** dispatch strictly PII-redacted structured claim and flag summaries via `InferenceMode.PREFER_ON_DEVICE` with `inCloudParams: { model: "gemini-3.5-flash-lite" }`.
2. **WHEN** Chrome Desktop v139+ on-device Gemini Nano is ready, **THE SYSTEM SHALL** execute Feature B locally offline; **WHEN** running on an unsupported browser, **THE SYSTEM SHALL** seamlessly fall back to cloud `gemini-3.5-flash-lite` using only the PII-redacted payload.

### REQ-07: Feature C — Deep Policy Cross-Check & Formal Complaint/Appeal Drafting (`InferenceMode.ONLY_IN_CLOUD`)
1. **WHEN** the user requests a deep insurance policy cross-check or AI-assisted drafting of formal dispute/appeal/regulator letters, **THE SYSTEM SHALL** dispatch via `InferenceMode.ONLY_IN_CLOUD` using `inCloudParams: { model: "gemini-3.5-flash-lite" }`.
2. **WHEN** the user requests Feature B or C, **THE SYSTEM SHALL** validate the final payload before invoking the SDK. Feature B accepts only redacted line-item and flag fields. Feature C accepts only redacted structured audit evidence plus identifier-free policy clauses.
3. **IF** a policy clause contains an unresolved identifier, a payload field is unknown, or a field contains unrestricted bill text, **THE SYSTEM SHALL** block the request locally and identify what needs correction. Original uploads and redaction before-values shall remain local.

### REQ-08: Live Inference Route Transparency Badge
1. **WHEN** any AI-generated result (Feature A, B, or C) renders in the UI, **THE SYSTEM SHALL** label the result “On this device” or “Online with personal details removed” from `result.response.inferenceSource`. If the SDK omits the source, display “Processing location unavailable.” Technical values belong in details.

2. **WHEN** the user opens **How we checked**, **THE SYSTEM SHALL** show the observed processing source or deterministic status, App Check configuration, the active price threshold and Gemini Nano readiness. If the model requires preparation, provide a user-initiated download with progress.

### REQ-09: Zero-PII Local Privacy Shield & Redaction Diff
1. **WHEN** any bill text or structured `ClaimDocument` enters the privacy shield (`src/lib/privacy/redactor.ts`), **THE SYSTEM SHALL** deterministically strip patient names, dates of birth, SSNs, phone numbers, email addresses, street/mailing addresses, and Member/Policy/Account IDs.
2. **THE SYSTEM SHALL** preserve 100% of `CPT`, `HCPCS`, `ICD-10`, `CARC`, and `RARC` codes, CPT modifiers, and dollar amounts unchanged.
3. **THE SYSTEM SHALL** output a structured `RedactionDiff` object and make the local before/after comparison available under “How we protect your details” before any cloud-capable action. The initial upload screen shall explain that the original stays on the device and a summary with personal details removed may be processed online.

### REQ-10: Published rates by country of service
1. **THE SYSTEM SHALL** ship a sourced U.S. offline pricing snapshot and locally importable U.S. reference datasets under `src/data/`:
   - `cms-mpfs.json`: ≥40 CPT codes with published CMS MPFS allowances in integer cents spanning ER, imaging, MPFS-priced lab services and surgery. Each rate identifies its CMS source, effective period, locality and facility setting.
   - `ncci-pairs.json`: ≥15 mutually exclusive / bundled CMS NCCI procedure-to-procedure CPT pairs (including `80053` CMP alongside component assays such as `82310` and `84132`, plus additional lab/ER/surgical bundles).
   - `carc-rarc.json`: Standard X12 CARC and RARC codes including `CO-50`, `CO-97`, `CO-16`, `CO-197`, `PR-1`, and supporting codes.
   - `sample-policies.json`: Synthetic insurance policy coverage clauses (emergency prudent-layperson, diagnostic imaging necessity, preventive/lab coverage, prior-authorization exceptions) plus user-editable policy text support.
2. **WHEN** a supported country is detected or manually selected while online, **THE SYSTEM SHALL** automatically check its configured official pricing source and fetch the applicable versioned reference data. Requests may identify a public country or release, while bill text, addresses, service dates and line items stay local. U.S. sources include the [CMS physician payment files](https://www.cms.gov/medicare/payment/fee-schedules/physician/national-payment-amount-file) and [CMS clinical laboratory payment files](https://www.cms.gov/medicare/payment/fee-schedules/clinical-laboratory-fee-schedule-clfs/files).
3. **WHEN** matching a charge, **THE SYSTEM SHALL** use the schedule and release effective on the service date, matching code, units, applicable modifier, locality, setting and payment variant where relevant. Clinical diagnostic lab tests priced under CLFS shall use that schedule. The dashboard and packets shall identify the country, currency, benchmark schedule, source link, release and effective period separately from the billed charge or patient responsibility.
4. **IF** the source is unreachable or a refresh is incomplete or invalid, **THE SYSTEM SHALL** use a validated snapshot for the same country and schedule when applicable, display its source and last successful refresh (or bundled release), and continue the audit. If no comparable effective rate exists, the line shall be unbenchmarked.

5. **WHEN** a bill is opened, **THE SYSTEM SHALL** identify the country of service on-device from an explicit service-country field or an unambiguous treating-facility address and display the country as “Detected from bill.” The patient's home address, insurer mailing address, browser locale and currency symbol alone are insufficient evidence.
6. **IF** service-location evidence is absent or conflicting, **THE SYSTEM SHALL** defer country-specific rate lookup. Ask “Where did you receive care?” only when the answer would enable a comparison. Offer “I’m not sure” and continue with available checks.
7. **WHEN** the user chooses a country in the upload form or changes it on the dashboard, **THE SYSTEM SHALL** label it “Manually selected” and give it precedence for that bill, including over pending extraction or pricing responses. Invalidate the old comparisons, dependent flags and drafts, then recalculate before displaying or exporting the new report. A new bill starts with its own country selection.
8. **WHERE** a country offers a supported schedule, **THE SYSTEM SHALL** compare only matching services with compatible coding, tariff scope, currency and units. A change of country shall preserve the bill’s original amounts and currency. If the country lacks a supported source, display “Pricing unavailable for this country” and keep unmatched lines out of price flags and benchmark totals.
9. **WHEN** the user opens “Country of care” on upload or on the dashboard, **THE SYSTEM SHALL** offer every officially assigned ISO 3166-1 country and territory, including entries without pricing coverage. Users can browse alphabetically or type a partial name, common alias or two-letter code. Search shall ignore case and accents, support keyboard and touch selection, and expose each option’s name and coverage to screen readers. “UK” shall find United Kingdom and “USA” shall find United States.
10. **WHEN** displaying a country option, **THE SYSTEM SHALL** show its active pricing scope (for example, “Ontario · OHIP physician services”) or “Bill review only.” If a tariff depends on a region or scheme the bill does not identify, use explicit bill evidence first. Ask for the missing detail only if it would unlock an applicable comparison and allow the user to skip. A country match alone cannot establish eligibility for a scheme.
11. **WHERE** a public schedule can be lawfully retrieved and matched by service, currency, jurisdiction and effective date, **THE SYSTEM SHALL** support adding it independently of the country picker. The initial pricing targets are listed below. Mark a schedule available only after fetching a real release and reproducing a published rate or range. Preserve the meaning of the source amount, including ranges, package prices and payer contributions.
12. **WHEN** verifying Phase 1, **THE SYSTEM SHALL** demonstrate that the picker contains each assigned country code exactly once, that name, alias and code searches reach the same selection, and that a user can complete selection by keyboard on desktop and by touch on mobile. For each active schedule, exercise an in-scope synthetic bill and an out-of-scope line. Also exercise an ambiguous bill, a manual override during a pending fetch, and a country with bill review only.

#### Initial pricing sources to integrate

| Country | Applicable comparison | Official source |
| --- | --- | --- |
| United States | Medicare physician and clinical laboratory allowances | CMS releases in REQ-10.2 |
| Australia | MBS item schedule fees | [MBS Online downloads](https://www.mbsonline.gov.au/internet/mbsonline/publishing.nsf/Content/Downloads) |
| Belgium | Consultation and visit fees under the applicable tariff | [INAMI physician tariffs](https://www.inami.fgov.be/fr/themes/soins-de-sante-cout-et-remboursement/les-prestations-de-sante-que-vous-rembourse-votre-mutualite/prestations-de-soins-individuelles/honoraires-prix-et-remboursements/honoraires-prix-et-remboursements-des-medecins-visites-et-consultations) |
| Canada | Ontario physician services insured under OHIP | [Ontario fee schedule master](https://www.ontario.ca/page/ohip-schedule-benefits-and-fees) |
| France | Procedures with a published tariff for the matching CCAM code and circumstances | [Assurance Maladie CCAM](https://www.ameli.fr/etablissement/exercice-professionnel/nomenclatures-codage/codage-actes-medicaux-ccam) |
| India | CGHS packages for eligible claims, matched by city tier, facility and ward entitlement | [CGHS rate notification](https://nta.esic.gov.in/attachments/circularfile/CGHS_rates_applicable_for_treatment_at_healthcare_organisation_English_1762758908.pdf) |
| New Zealand | ACC contributions for eligible injury treatment under the applicable regulations | [ACC provider payments](https://www.acc.co.nz/for-providers/invoicing-us/paying-patient-treatment) |
| Singapore | Published private-sector fee ranges, matched to the relevant professional or hospital component | [Ministry of Health fee benchmarks](https://www.moh.gov.sg/managing-expenses/bills-and-fee-benchmarks/hospital-bills-and-fee-benchmarks/) |
| United Kingdom | NHS England secondary-care payment benchmarks for matching commissioner/provider activity in England | [NHS England payment scheme](https://www.england.nhs.uk/pay-syst/nhs-payment-scheme/) |

### REQ-11: Deterministic Fraud & Abuse Engine (Zero LLM Math)
1. **THE SYSTEM SHALL** implement all billing calculations and discrepancy detection in pure TypeScript under `src/lib/audit/` using integer minor units for the bill's stated currency (cents for USD). The CPT, NCCI, Medicare and CARC rules below apply to compatible U.S. claims.
2. **Rule 1 (Duplicate / Phantom Charge):** **WHEN** two or more line items share an identical `(cptCode, serviceDate)` without a valid repeat modifier (`59`, `76`, or `91`), **THE SYSTEM SHALL** flag the duplicate charge and compute the exact duplicate overcharge in cents.
3. **WHEN** a line item's billed charge exceeds the configured multiplier (default `3.0×`) times its matched country-specific benchmark for the billed units, **THE SYSTEM SHALL** report the price-spike flag, ratio and difference in the billed currency against the cited schedule.
4. **Rule 3 (NCCI CPT Unbundling):** **WHEN** a comprehensive/primary CPT code and a mutually exclusive component CPT code from `ncci-pairs.json` are billed separately on the same `serviceDate` (without a valid distinct-service override modifier), **THE SYSTEM SHALL** flag the unbundled CPT pair and compute the potential component overcharge.
5. **Rule 4 (ER / E&M Upcoding):** **WHEN** a claim includes a Level 4 or Level 5 ER E&M code (`99284` or `99285`) paired exclusively with low-acuity `ICD-10` diagnosis codes, **THE SYSTEM SHALL** flag a potential ER acuity upcoding discrepancy citing the E&M code and diagnoses.
6. **Rule 5 (Contradictory / Wrongful Denial):** **WHEN** a claim or line item carries a CARC denial/adjustment code whose rationale contradicts the associated `ICD-10` diagnosis and applicable policy coverage clause, **THE SYSTEM SHALL** flag a potential wrongful/contradictory denial citing the CARC code, ICD-10 code, and policy clause.
7. **WHEN** multiple rules flag the same charge, **THE SYSTEM SHALL** identify each finding and compute a reproducible risk score and potential discrepancy total without counting the same cents twice.
8. **IF** a comparable rate from the selected country is unavailable, **THE SYSTEM SHALL** mark the line as unbenchmarked and omit it from price-spike calculations. Packet wording shall label each calculated difference with its country, currency and benchmark schedule.
9. **IF** diagnoses or coverage criteria are missing or inconclusive, **THE SYSTEM SHALL** identify the missing evidence before drawing a conclusion about acuity or coverage.

### REQ-12: One-Click Synthetic Sample Cases & Multi-Format Bill Upload
1. **WHEN** a user opens Marrow, **THE SYSTEM SHALL** start with **Check my bill** and **Try an example**. The latter opens a single synthetic bill with a duplicate MRI charge, an emergency room billing-level question, overlapping bloodwork and an imaging denial. The four individual cases are available under **More examples**. Every successful review shall show billed amounts by line in a chart with accessible text values.
2. **WHEN** a user selects any sample case, **THE SYSTEM SHALL** execute parsing/loading → PII redaction → deterministic audit → forensic dashboard rendering immediately (and trigger AI triage when Firebase AI or Gemini Nano is available).
3. **WHEN** a user drops a file on the dashboard or selects it with the file picker, **THE SYSTEM SHALL** accept JPEG/PNG bill photos, PDF bills, TXT bills and JSON claims, and allow selecting a seeded policy or pasting custom coverage text. Phase 2 extends the same entry points to `.edi` and `.x12`.

### REQ-13: Patient Bill Review & 3-Packet Downloads
1. **WHEN** a bill is ready, **THE SYSTEM SHALL** lead with the best-supported finding, the specific charges that support it, and a question the person can copy. Rank direct evidence ahead of speculative findings. Show limitations for incomplete, unpriced or inconclusive bills. Use the warm-parchment palette and Georgia headings. When there are no findings, summarize the checks completed. Place detailed lines, scores, sources and the privacy diff under clearly labeled details.
2. **WHEN** a U.S. audit report is available, **THE SYSTEM SHALL** recommend the letter that fits the finding, offer a preview and default download to PDF. Keep the other applicable recipients and Markdown under “Other options”. The three packet types are:
   - **Insurer Internal Appeal Letter**
   - **State Insurance Commissioner Complaint Packet**
   - **Hospital Billing Dispute Letter**
3. **EACH** exported packet **SHALL** cite exact deterministic audit evidence (CPT/HCPCS codes, CMS rates, NCCI pairs, CARC codes, policy clauses) and embed the persistent disclaimer.
4. **IF** cloud drafting is unavailable, **THE SYSTEM SHALL** build the applicable packets locally from the deterministic report and citations in both formats.
5. **WHEN** exporting a non-U.S. report, **THE SYSTEM SHALL** use the selected country’s applicable evidence and identify a regulator only when the destination has been verified for that jurisdiction. If no destination is verified, offer the billing dispute for the provider and mark regulator routing unavailable.

### REQ-14: Objective Forensic Language & Persistent Disclaimer
1. **THE SYSTEM SHALL** express all findings in objective, non-defamatory forensic language (e.g., *"potential billing discrepancy"*, *"3.8× above CMS benchmark"*, *"unbundled CPT pair"*) without accusing real insurers or providers of crimes.
2. **THE SYSTEM SHALL** render a persistent, subtle, non-dismissable medical/legal disclaimer on every UI view and include it in every downloaded PDF and Markdown packet:
   > *"For informational billing analysis only; not legal or medical advice."*

---

## Phase 2 — Kiroween Frankenstein & MCP Expansion

### REQ-15: Native Deterministic EDI X12 835 / 837 Parser & Serializer
1. **WHEN** a user uploads or passes an `.edi` or `.x12` transaction (835 ERA remittance or 837 claim), **THE SYSTEM SHALL** deterministically parse envelope (`ISA`, `GS`, `ST`, `SE`, `GE`, `IEA`), claim (`CLP`/`CLM`), service-line (`SVC`/`SV1`/`SV2`), adjustment (`CAS`), diagnosis (`HI`), date (`DTM`/`DTP`), and entity (`NM1`, `REF`) segments into a normalized `ClaimDocument` in `src/lib/parsers/`.
2. **WHEN** a parsed X12-backed `ClaimDocument` (or structured X12 representation) is passed to the serializer, **THE SYSTEM SHALL** deterministically emit valid EDI X12 835/837 output preserving segment/element delimiters and achieving structural and semantic round-trip equivalence (`parse(serialize(doc)) ≅ doc` and canonical `serialize(parse(edi)) ≅ edi`).

### REQ-16: Local CMS / NCCI / CARC MCP Server
1. **THE SYSTEM SHALL** include a local Model Context Protocol server in `mcp-server/` registered in `.kiro/settings/mcp.json`.
2. **WHEN** queried by an MCP client inside Kiro IDE, **THE SYSTEM SHALL** expose deterministic lookup tools backed by `src/data/` for CMS MPFS allowable rates, CMS NCCI unbundling pairs, and X12 CARC/RARC denial code definitions.

### REQ-17: `fast-check` Property-Based Test Suite
1. **THE SYSTEM SHALL** include Vitest + `fast-check` property-based tests verifying 5 formal correctness properties across generated inputs:
   - **P1 (Line-Item Total Conservation):** Within each currency, the sum of the line-item amounts in minor units equals the claim total in that currency.
   - **P2 (PII Redactor Code Preservation):** All valid CPT, HCPCS, ICD-10, CARC/RARC codes and dollar amounts remain intact after PII redaction.
   - **P3 (Duplicate Detection Guarantee):** Any claim containing two items with identical `(cptCode, serviceDate)` and no repeat modifier (`59`, `76`, `91`) deterministically emits a duplicate flag.
   - **P4 (Monotonic Price Risk Score):** Increasing a line item's billed-to-benchmark ratio (holding all other inputs fixed) never lowers the deterministic claim risk score.
   - **P5 (EDI X12 Parse–Serialize Round-Trip):** Valid X12 835/837 structures round-trip cleanly between parser and serializer.

### REQ-18: Kiro Save-Time Automation Hooks
1. **THE SYSTEM SHALL** define `.kiro/hooks/` automations that:
   - Auto-run relevant Vitest + `fast-check` tests when files are saved in `src/lib/audit/`, `src/lib/privacy/`, or `src/lib/parsers/`.
   - Auto-scan `src/data/fixtures/` and `src/` on save to verify zero real SSN/phone/email PII patterns and zero non-Firebase or mock AI imports.
