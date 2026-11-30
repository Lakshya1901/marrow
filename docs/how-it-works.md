# How Marrow works

[Open the app](https://usemarrow.web.app/) · [Interactive review guide](https://usemarrow.web.app/how-it-works) · [Firebase architecture](firebase-logic.md)

## Architecture and data boundaries

```mermaid
flowchart LR
  subgraph Device["User’s browser"]
    R["Original bill"] --> P["PDF, local OCR, or Gemini Nano"]
    P --> D["Deterministic audit"]
    E["User-entered insurer amounts"] --> D
    D --> O["Editable letter and PDF"]
    D --> V["Validated, previewable billing summary"]
  end
  subgraph Firebase
    H["Hosting"]
    RC["Remote Config"]
    DB["Firestore public dataset release"]
    AC["App Check"] --> AI["AI Logic cloud endpoint"]
  end
  H -->|App, OCR assets, and public snapshots| Device
  RC -->|Rate threshold and cloud help switch| Device
  DB -->|Release metadata only| Device
  V -->|Only after user requests online help| AC
  O -->|Patient reviews, attaches, and submits| Portal["Official insurer or hospital channel"]
```

The app keeps the original, extracted text, comparison amounts, and letter edits in the session. The cloud payload is a validated projection of the local audit. It omits names, account IDs, facility details, dates, and original files. Procedure codes and amounts can still reveal details of care. Public dataset requests carry no bill details. The optional country schedule refresh requests that country’s public rate snapshot.

App Check uses limited-use tokens when configured. Remote Config can disable cloud help without changing the consent requirement. AI explains findings or suggests wording. TypeScript rules compute the flags and amounts using the bill and matching references. A flagged charge is an item to check with the provider or plan.

## Dataset

| Source | What Marrow uses |
| --- | --- |
| [CMS Physician Fee Schedule](../src/data/cms-mpfs.json) and [Clinical Laboratory Fee Schedule](../src/data/cms-clfs.json) | Dated subsets, with the source URL, release ID, currency and service setting stored with the rates |
| [International snapshots](../src/data/verified-intl-schedules.json) | Selected public benchmarks keyed by country and, where applicable, the local scheme |
| [CMS coding edits](../src/data/ncci-pairs.json) and [X12 remittance codes](../src/data/carc-rarc.json) | Selected code pairs and adjustment or remark codes |
| [Multi-visit demo](../src/data/fixtures/sample-cases.ts) | Combines fictional records for a possible duplicate knee MRI, overlapping lab charges and a denied brain MRI. The $3,982 estimate depends on corrections. |
| [Fictional hospital bill](../src/data/fixtures/duplicate-mri.json) and [insurance statement](../src/data/fixtures/duplicate-mri-eob.json) | Reproducible $1,020 vs. $530 comparison with a $490 possible duplicate |
| [Other fictional bills](../src/data/fixtures) and [sample policy terms](../src/data/sample-policies.json) | Tests and demonstration scenarios |

Published rates vary by service date, setting and jurisdiction. A Medicare or other public rate can help frame a question about a bill. Check the matching insurer statement for the amount actually covered or owed.

## Filing and privacy

Download a reimbursement claim or appeal PDF, gather the items your insurer requests, then submit in its official portal. Use the URL from your insurance card, insurer website, or denial notice. Hospitals and insurers cannot browse your Marrow review. They receive the documents you choose to submit to them.

## Related tools

[CMS](https://www.cms.gov/medical-bill-rights/help/guides/explanation-of-benefits) explains how to read an insurer statement. [Goodbill](https://www.goodbill.com/) offers plan and member billing services. [Dollar For](https://forms.dollarfor.org/eligibility_screener.php) helps screen for hospital assistance. Marrow combines an on-device bill review, an inspectable opt-in AI explanation, and a patient-controlled filing handoff.

## How the options compare

| Capability | Marrow | Cloud chatbots | [Goodbill](https://www.goodbill.com/) | [CMS guides](https://www.cms.gov/medical-bill-rights) | [Dollar For](https://forms.dollarfor.org/eligibility_screener.php) |
| --- | --- | --- | --- | --- | --- |
| Original bill | Stays on device | Upload and retention vary | Service intake | Patient reads the guide | Assistance screening intake |
| Billing calculations | Integer minor-unit rules | Generated answers need checking | Advocacy team review | Explains how to check | Assistance eligibility |
| AI gateway | App Check limited-use tokens | Product-specific | Service intake | Public reference | Screener |
| Live controls | Remote Config and public Firestore catalog | Product-specific | Service procedures | Published guidance | Hospital policies |
| Continuity | Optional anonymous checklist | Product-specific history | Case follow-up | Patient-managed | Application support |
| Timing visibility | Device and cloud path timings | Product-specific | Case turnaround | Public reference | Screener |
