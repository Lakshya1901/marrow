# Firebase logic in Marrow

[Inspect the live runtime](https://usemarrow.web.app/firebase-logic) · [How the bill review works](how-it-works.md)

**Private by design. Relentless on billing errors.**

```mermaid
flowchart LR
    H[Firebase Hosting: app and public rate data] --> B
    R[Remote Config: threshold, switch, model, notice] --> B
    C[Firestore public catalog] --> B
    subgraph Device[Browser]
      B[Original bill: local parser, OCR, or AI Logic ONLY_ON_DEVICE] --> M[Deterministic audit and editable packet]
      M --> V[Preview and validate structured summary]
      M --> S[Preview fixed checklist fields]
    end
    V -->|User opts in| AC[App Check limited-use tokens]
    AC --> AI[AI Logic PREFER_ON_DEVICE fallback or ONLY_IN_CLOUD wording]
    S -->|User saves| U[Anonymous Auth]
    U --> F[Firestore: users / uid / savedReviews]
    M -->|Duration only| P[Performance Monitoring]
```

| Firebase service | Responsibility and boundary |
| --- | --- |
| Hosting | Delivers the static app, OCR assets, and bundled reference data. Upload processing is local. |
| AI Logic | `ONLY_ON_DEVICE` can read the original locally. `PREFER_ON_DEVICE` can explain validated findings with optional cloud fallback. `ONLY_IN_CLOUD` suggests wording after a separate action. The rules engine calculates billing amounts. |
| App Check | Uses reCAPTCHA Enterprise in production. AI Logic requests limited-use tokens when configured. Replay protection also depends on service enforcement. |
| Remote Config | Changes the benchmark threshold, cloud switch, allowlisted model, and public notice. The cloud switch is gated by App Check and user consent. |
| Firestore | Serves public catalog documents and stores opt-in owner-scoped checklists with a fixed field schema. |
| Authentication | Provides an anonymous browser session for checklist access. Clearing browser data or signing out can end access to the anonymous UID. |
| Performance Monitoring | Records six client timing paths, using duration-only custom traces. Firebase may collect default SDK metadata such as browser and app URL. |

Original documents and direct identifiers stay in the browser. An online AI summary can contain billing codes and amounts, which can remain sensitive even without names. Checklists store a fixed title, currency, optional savings amount, country, rule IDs, line count, status, and save time. Checklists should always be treated as private. The account and record IDs are Firebase-generated and independent of bill identifiers.

## How the options compare

| Capability | Marrow | Cloud chatbots | [Goodbill](https://www.goodbill.com/) | [CMS guides](https://www.cms.gov/medical-bill-rights) | [Dollar For](https://forms.dollarfor.org/eligibility_screener.php) |
| --- | --- | --- | --- | --- | --- |
| Original bill | Stays on device | Upload and retention vary | Service intake | Patient reads the guide | Assistance screening intake |
| Billing calculations | Integer minor-unit rules | Generated answers need checking | Advocacy team review | Explains how to check | Assistance eligibility |
| AI gateway | App Check limited-use tokens | Product-specific | Service intake | Public reference | Screener |
| Live controls | Remote Config and public Firestore catalog | Product-specific | Service procedures | Published guidance | Hospital policies |
| Continuity | Optional anonymous checklist | Product-specific history | Case follow-up | Patient-managed | Application support |
| Timing visibility | Device and cloud path timings | Product-specific | Case turnaround | Public reference | Screener |
