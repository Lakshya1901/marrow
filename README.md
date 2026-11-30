# Marrow

**Make every charge answer for itself.** Compare a medical bill with what insurance says you owe, flag questionable charges, and prepare a dispute or claim packet. The original bill stays on your device.

[Open Marrow](https://usemarrow.web.app/) · [How it works](https://usemarrow.web.app/how-it-works) · [Architecture and control flow](docs/how-it-works.md) · [Dataset](src/data) · [Firebase setup](FIREBASE_SETUP.md)

## Try it

Choose **Try the multi-visit example**. The fictional bill shows up to $3,982 in potential savings across a possible duplicate, overlapping lab charges, and a denied scan. See what would need to change, preview the data used for optional AI, and download a packet.

```sh
npm ci
npm run dev
```

## How it compares

[CMS guides](https://www.cms.gov/initiatives/your-patient-rights/medical-bill-rights/get-help/guides-resources/check-your-bill-errors) teach patients to review a bill. [Goodbill](https://www.goodbill.com/) offers claim review and advocacy for self-funded plans. [Dollar For](https://forms.dollarfor.org/eligibility_screener.php) screens for hospital financial assistance. Marrow gives patients a self-service path from a local bill comparison to a packet they choose when and where to send.

Built for #BuildHybridAI 2026 with Firebase AI Logic, App Check, Remote Config and Firebase Hosting. The dataset page supports a read-only Cloud Firestore release record. [Demo script and judge steps](devpost-submission.md)
