# Marrow — Healthcare Compliance, Privacy & Safety Steering

## Mandatory Compliance Guardrails

### 1. 100% Firebase AI Logic — Zero Third-Party or Mock AI in Production
- Every generative AI call in application runtime code (`src/`) MUST use `firebase/ai` (`getAI`, `getGenerativeModel`, `GoogleAIBackend`, `InferenceMode`).
- NEVER import or call OpenAI, Anthropic, `@google/generative-ai`, `@google/genai`, custom Gemini REST endpoints, or mock/fake AI providers in production code under `src/`.
- Automated `.kiro/hooks/` and tests enforce this rule on save.

### 2. Strict Pre-Cloud Zero-PII Privacy Boundary
- **Raw data never leaves the browser:** Raw uploaded bill photos, raw PDF contents, and unredacted bill text are handled strictly locally (`InferenceMode.ONLY_ON_DEVICE` for Route A and local deterministic parsers/redactor).
- **No silent fallback on Route A:** Never catch an `ONLY_ON_DEVICE` failure and silently retry in the cloud. Surface a clear status message explaining local requirements and privacy protection.
- **Mandatory Redaction Before Cloud-Capable Routes:** Any input dispatched to Route B (`PREFER_ON_DEVICE`, which can fall back to cloud) or Route C (`ONLY_IN_CLOUD`) MUST pass through `src/lib/privacy/redactor.ts` first.
- **Required Strip List:** Patient names, dates of birth, SSNs, phone numbers, email addresses, street/mailing addresses, Member IDs, Policy IDs, and Account/MRN identifiers.
- Preserve CPT, HCPCS, ICD-10, CARC and RARC codes, modifiers and dollar figures in their typed billing fields. Compare service dates locally. Use relative service-day labels if an explanation needs to distinguish dates.
- Show the side-by-side diff locally. At dispatch, validate the serialized payload against permitted fields and values, including any user-supplied policy clause. Block ambiguous text, unknown fields and identifiers before the SDK receives the request. Keep before-values out of prompts, logs and telemetry.

### 3. Objective, Non-Defamatory Forensic Language
- Never accuse real or named insurers, hospitals, or clinicians of crimes, illegal conduct, or intentional fraud.
- Frame all findings with objective, evidence-backed forensic phrasing:
  - *"Potential billing discrepancy"*
  - *"Billed charge is 3.8× above CMS MPFS benchmark (\$1,420.00 vs. \$373.68)"*
  - *"Mutually exclusive CMS NCCI CPT pair on same date of service"*
  - *"Potential level-of-care / acuity mismatch for ER E&M code 99285"*
  - *"Potential coverage discrepancy under policy clause and CARC CO-50"*
- Every flagged finding MUST cite exact verifiable metadata (CPT/HCPCS code, ICD-10 code, CMS MPFS rate, NCCI pair, CARC/RARC code, or policy clause).

### 4. Synthetic Data Only (Zero Real PII / PHI)
- All sample cases (`src/data/fixtures/`), policy templates, and unit/property test fixtures MUST be 100% synthetic.
- Synthetic identifiers must never match valid SSN formats or real personal contact details (keep committed sample fixtures completely free of realistic SSN/phone/email strings, or use safe dummy placeholders that hooks distinguish cleanly if testing redactor syntax inside isolated unit tests).
- `.kiro/hooks/` scans `src/data/fixtures/` and `src/` on save to catch accidental real PII patterns.

### 5. Persistent Medical & Legal Disclaimer
- Every application screen and every exported PDF/Markdown packet (Insurer Appeal, Hospital Dispute, Regulator Complaint) MUST prominently display:
  > *"For informational billing analysis only; not legal or medical advice."*

### 6. Client-Side Storage & Credential Hygiene
- No patient bill data or PII is persisted to remote databases or analytics trackers in Phase 1; processing stays in client memory.
- Only public `NEXT_PUBLIC_FIREBASE_*` configuration keys and optional localhost `FIREBASE_APPCHECK_DEBUG_TOKEN` wiring belong in `.env.example` / `.env.local`; never hardcode credentials or API keys in source files.
