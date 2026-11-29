# Marrow — Technology Steering

## Core Stack
- **Framework:** Next.js (App Router) + TypeScript (strict mode)
- **Styling & UI:** Tailwind CSS + shadcn/ui ("Medical Forensic X-Ray" dark charcoal/slate theme with cyan, amber, and crimson severity accents)
- **Testing:** Vitest + `fast-check` (property-based testing)
- **Client Export:** `jspdf` for client-side PDF generation + clean Markdown string builders
- **Runtime Target:** Runs out-of-the-box on `http://localhost:3000` with zero cloud deployment required; clean env configuration for Firebase Hosting or Vercel deployment later

## Runtime AI — Strictly 100% Firebase AI Logic
Every generative AI call in production runtime code (`src/`) MUST use `firebase/ai` (`getAI`, `getGenerativeModel`, `GoogleAIBackend`, `InferenceMode`) from the `firebase` JS SDK v13+.
- **Prohibited in `src/`:** NEVER import or call OpenAI, Anthropic, `@google/generative-ai`, `@google/genai`, raw Gemini REST `fetch` endpoints, or mock/stub AI providers in application code.
- **Firebase Initialization (`src/lib/firebase/client.ts`):**
  - Uses `initializeApp` reading `NEXT_PUBLIC_FIREBASE_*` environment variables.
  - Initializes **Firebase App Check** using `ReCaptchaEnterpriseProvider` in production and `self.FIREBASE_APPCHECK_DEBUG_TOKEN` support for `localhost` development.
  - Optionally reads **Firebase Remote Config** (`firebase/remote-config`) to dynamically tune the CMS benchmark overcharge multiplier threshold (defaulting deterministically to `3.0` when unconfigured or offline).
  - When Firebase configuration is missing, put setup details in developer diagnostics. Patients can continue using the audit, samples, redactor and local letters. Explain an unavailable action where the person attempts it.

## Hybrid Routing Policy (`src/lib/ai/hybrid-router.ts`)
Inference routing is enforced *before* dispatch and never silently bypasses privacy boundaries:

1. **Feature A — Raw Bill Image/Text Extraction & PII Verification (`InferenceMode.ONLY_ON_DEVICE`)**
   - Uses Chrome built-in Gemini Nano via single-turn `generateContent()` with `responseMimeType: "application/json"`.
   - Accepts inline base64 image parts (JPEG/PNG, never URLs) or locally extracted/chunked text enforcing Chrome's 6,000-token on-device input guard via chunking/truncation (PDFs are parsed/rendered strictly client-side before local extraction).
   - **Never silently catch and fall back to cloud.** If local Gemini Nano is unavailable or errors, keep all raw patient data strictly on-device and return a clear, actionable status message.
2. **Feature B — Instant Line-Item Triage & Plain-English Flag Explanations (`InferenceMode.PREFER_ON_DEVICE`)**
   - Runs locally offline on Chrome Desktop v139+ when Gemini Nano is ready; falls back seamlessly to cloud (`inCloudParams: { model: "gemini-3.5-flash-lite" }`) on unsupported browsers.
   - Accepts **ONLY PII-redacted** structured claim/audit summaries (enforced by a runtime redaction guard before dispatch).
3. **Feature C — Deep Policy Cross-Check & Formal Complaint / Appeal Drafting (`InferenceMode.ONLY_IN_CLOUD`)**
   - Uses `inCloudParams: { model: "gemini-3.5-flash-lite" }`.
   - Accepts only redacted structured audit JSON and validated, identifier-free coverage clauses. If a pasted clause cannot be safely isolated from patient details, keep it local and offer a seeded clause.

### Route Transparency & User Gesture
- **Enable private reading.** Contextual user-click button invoking Chrome's Prompt API (`LanguageModel.availability()` and `LanguageModel.create({ monitor })`) to surface real download progress and readiness state.
- **Live Inference Route Badge:** Translate the SDK source into “On this device” or “Online with personal details removed.” Keep raw values in details. Treat missing metadata as unknown.

## Deterministic Fraud & Abuse Engine (`src/lib/audit/`)
Pure TypeScript, zero network I/O, zero LLM calls, money represented internally in integer minor units with an explicit currency.
Keep rate refresh outside the audit engine. A localhost or hosted Next.js server can retrieve and normalize public fee schedules by country and serve a versioned snapshot to the browser. Only the selected country and public release identifiers are needed for refresh. Resolve the facility country on-device. Key cached rates by country, schedule and release. Discard a response if the bill or selection changed during the fetch. Validate the entire release before replacing a cached snapshot. Pin the chosen snapshot to the audit so its displayed and exported figures agree. Use CLFS for covered schedule lookups on clinical lab codes. Bundled reference data in `src/data/` supports offline use:
- `cms-mpfs.json` — At least 40 CPT codes with published MPFS allowances in cents. Cite the release, locality and facility setting for each rate. Include lab codes with applicable MPFS rates. Mark unmatched services as unbenchmarked.
- `ncci-pairs.json` — 15+ mutually exclusive / Column 1–Column 2 CMS NCCI procedure-to-procedure pairs (e.g., `80053` CMP vs `82310` calcium / `84132` potassium, `85025` vs `85027`, etc.).
- `carc-rarc.json` — Standard X12 CARC and RARC adjustment/denial codes (`CO-50`, `CO-97`, `CO-16`, `CO-197`, `PR-1`, etc.).
- `sample-policies.json` — Synthetic health plan policy coverage clauses for cross-checking denials.

### Five Deterministic Rules for U.S. Claims
1. **Duplicate / Phantom Charge:** Identical `(cptCode, serviceDate)` across multiple line items without a valid repeat modifier (`59`, `76`, or `91`).
2. **CMS benchmark price spike.** Compare the billed cents with the applicable MPFS or CLFS allowance for the billed units. Flag a ratio strictly above the threshold (default `3.0`) and report the difference in cents.
3. **NCCI CPT Unbundling:** Comprehensive/primary CPT and mutually exclusive component CPT billed separately on the same `serviceDate` (without valid distinct-service override modifier).
4. **ER / E&M Upcoding:** Level 4 or Level 5 ER E&M codes (`99284`, `99285`) paired **exclusively** with low-acuity `ICD-10` diagnosis codes.
5. **Contradictory / Wrongful Denial:** Cross-checks CARC denial code against associated `ICD-10` diagnosis and selected/uploaded policy coverage clauses.

## Zero-PII Pre-Cloud Privacy Shield (`src/lib/privacy/redactor.ts`)
Deterministic structured-field + regex scrubber stripping patient names, DOBs, SSNs, phone numbers, email addresses, street addresses, and Member/Policy/Account IDs while strictly preserving 100% of `CPT`, `HCPCS`, `ICD-10`, `CARC/RARC` codes and dollar figures. Produces a structured `RedactionDiff` rendered side-by-side in the UI.

## Phase 2 Architecture
- **EDI X12 835 / 837 Parser & Serializer (`src/lib/parsers/`):** Pure TypeScript deterministic parser and round-trip serializer for `.edi`/`.x12` files.
- **Local MCP Server (`mcp-server/`):** Exposes CMS MPFS rates, NCCI unbundling pairs, and CARC/RARC lookups to Kiro IDE via `.kiro/settings/mcp.json`.
- **Property-Based Tests:** `fast-check` specs covering conservation, preservation, duplicate detection, monotonicity, and X12 round-trip fidelity.
