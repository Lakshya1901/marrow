import type { Metadata } from "next";
import Link from "next/link";
import { DatasetRelease } from "@/components/DatasetRelease";
import { getAllAvailableSchedules } from "@/lib/pricing/schedule-registry";
import ncci from "@/data/ncci-pairs.json";
import remittanceCodes from "@/data/carc-rarc.json";
import { SITE } from "@/lib/site";

export const metadata: Metadata = {
  title: "How it works | Marrow",
  description: "See how Marrow reviews bills, what data it uses, and where Firebase AI runs.",
};

const comparisons = [
  { name: "CMS billing guides", url: SITE.cmsBill, use: "Walk patients through checking an itemized bill and comparing it with an insurer’s statement.", marrow: "Put the two amounts side by side, flag repeated or overlapping charges, and turn the findings into questions for the billing office." },
  { name: "Goodbill", url: SITE.goodbill, use: "Offers claim review and hospital bill advocacy for self-funded plans and their members.", marrow: "Start a self-service review without an account, preview online AI data, and take the resulting packet to whichever official channel applies." },
  { name: "Dollar For", url: SITE.dollarFor, use: "Screens patients for hospital financial assistance and helps eligible patients apply.", marrow: "Review specific charges and insurer decisions. Patients can also use Dollar For to check financial assistance." },
];

const steps = [
  ["Read the original on your device", "Open a PDF, photo, or supported billing file. Local parsing and OCR work alongside Gemini Nano through Firebase AI Logic in device-only mode."],
  ["Check charges and compare statements", "Local rules flag repeated or overlapping charges, departures from a published benchmark, and possible coverage questions. Enter the insurer’s amount from the matching Explanation of Benefits."],
  ["Choose whether to use AI", "Ask Nano for an explanation on supported Chrome desktop. If you choose online fallback, a validator checks the exact billing summary before Firebase AI Logic tries Nano and can fall back to Gemini Flash Lite."],
  ["Decide what to share", "Edit a billing dispute, reimbursement claim, or appeal. Download the packet, then send or submit it through the official channel you choose."],
];

export default function HowItWorksPage() {
  const schedules = getAllAvailableSchedules();
  return (
    <main className="mx-auto min-h-screen w-full max-w-4xl px-5 sm:px-10">
      <header className="flex min-h-20 flex-wrap items-center justify-between gap-4 border-b border-rule py-2 text-action">
        <Link href="/" className="marrow-heading inline-flex min-h-11 items-center text-[1.75rem] text-brand">Marrow</Link>
        <Link href="/" className="inline-flex min-h-11 items-center text-sm font-medium underline underline-offset-4">Review a bill</Link>
      </header>
      <div className="space-y-10 py-8 sm:py-12">
        <header className="border-t-2 border-brand bg-sheet p-6 sm:p-8">
          <h1 className="marrow-heading text-4xl sm:text-6xl">How Marrow works</h1>
          <p className="mt-3 max-w-[60ch] leading-relaxed text-muted">Compare what the hospital asks for with what your insurer says you owe. See the original charges, the checks behind each finding, and what you can share when you’re ready.</p>
        </header>
        <section aria-labelledby="flow">
          <h2 id="flow" className="marrow-heading text-3xl">Control flow</h2>
          <ol className="mt-4 grid gap-4 border-l-2 border-brand pl-4 sm:pl-6">
            {steps.map(([title, description]) => <li key={title} className="relative border border-rule bg-sheet p-4 before:absolute before:-left-[1.32rem] before:top-5 before:size-2.5 before:rounded-full before:bg-brand sm:before:-left-[1.82rem]">
              <h3 className="font-semibold">{title}</h3><p className="mt-1 text-sm leading-relaxed text-muted">{description}</p>
            </li>)}
          </ol>
        </section>
        <section aria-labelledby="architecture">
          <h2 id="architecture" className="marrow-heading text-3xl">Architecture</h2>
          <figure className="mt-4 grid items-start gap-4 sm:grid-cols-2" aria-labelledby="architecture">
            <div className="h-full border-2 border-brand bg-sheet p-4 sm:p-5">
              <h3 className="text-lg font-semibold text-brand">On your device</h3>
              <ul className="mt-2 space-y-2 text-sm leading-relaxed">
                <li>Original bill → browser parser, local OCR or <strong>Gemini Nano</strong> through Firebase AI Logic</li>
                <li>Itemized charges and dated datasets → local audit rules</li>
                <li>Matching insurer statement amounts → local comparison</li>
                <li>Reviewed evidence → editable letter and downloadable PDF</li>
              </ul>
            </div>
            <div className="h-full border border-rule p-4 sm:p-5">
              <h3 className="text-lg font-semibold text-action">Firebase services</h3>
              <ul className="mt-2 space-y-2 text-sm leading-relaxed">
                <li><strong>Hosting</strong> serves the app, OCR assets and bundled datasets.</li>
                <li><strong>AI Logic and App Check</strong> handle optional cloud requests after the user chooses and the app validates the summary.</li>
                <li><strong>Remote Config</strong> tunes the rate flag threshold and can turn off cloud help.</li>
                <li><strong>Cloud Firestore</strong> can serve a read-only dataset release record. The app has a bundled copy.</li>
              </ul>
            </div>
            <div className="grid gap-3 text-sm font-medium text-action sm:col-span-2 sm:grid-cols-2">
              <p className="border-l-2 border-rule pl-3">Validated summary → patient chooses online AI → Firebase</p>
              <p className="border-l-2 border-rule pl-3">Downloaded PDF → patient chooses attachments → official portal</p>
            </div>
            <figcaption className="text-sm leading-relaxed text-muted sm:col-span-2">The original and the insurer comparison stay in the browser. Use the official portal to share the evidence you choose.</figcaption>
          </figure>
        </section>
        <section aria-labelledby="datasets">
          <h2 id="datasets" className="marrow-heading text-3xl">The datasets behind each check</h2>
          <p className="my-3 text-sm leading-relaxed text-muted">The example bills, insurance statement, and policy examples are fictional. Published rate snapshots cover selected codes, dates, and jurisdictions. A public rate supports a question about a charge. Your insurer’s statement and plan determine which amounts apply to you.</p>
          <DatasetRelease />
          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[25rem] border-collapse text-left text-sm">
              <thead className="border-b border-rule"><tr><th scope="col" className="py-2 pr-3">Source</th><th scope="col" className="py-2 pr-3">Release or scope</th><th scope="col" className="py-2 text-right">Rows</th></tr></thead>
              <tbody className="divide-y divide-rule">
                {schedules.map((schedule) => <tr key={`${schedule.countryCode}:${schedule.releaseId}`}>
                  <th scope="row" className="py-2 pr-3 font-medium"><a href={schedule.sourceUrl} target="_blank" rel="noreferrer" className="text-action underline">{schedule.scheduleName}</a></th>
                  <td className="py-2 pr-3">{schedule.countryCode} · {schedule.releaseId}</td><td className="py-2 text-right tabular-nums">{schedule.rates.length}</td>
                </tr>)}
                <tr><th scope="row" className="py-2 pr-3 font-medium"><a href="https://www.cms.gov/medicare/coding-billing/national-correct-coding-initiative-ncci-edits" target="_blank" rel="noreferrer" className="text-action underline">CMS NCCI</a></th><td className="py-2">Selected code pairs</td><td className="py-2 text-right">{ncci.length}</td></tr>
                <tr><th scope="row" className="py-2 pr-3 font-medium"><a href="https://x12.org/codes" target="_blank" rel="noreferrer" className="text-action underline">X12 remittance codes</a></th><td className="py-2">Selected adjustment and remark codes</td><td className="py-2 text-right">{remittanceCodes.length}</td></tr>
              </tbody>
            </table>
          </div>
          <a href={`${SITE.github}/tree/main/src/data`} className="mt-3 inline-flex min-h-11 items-center text-sm text-action underline underline-offset-4">Browse the dataset and fictional examples on GitHub</a>
        </section>
        <section aria-labelledby="comparison">
          <h2 id="comparison" className="marrow-heading text-3xl">How Marrow compares</h2>
          <dl className="mt-3 divide-y divide-rule">
            {comparisons.map(({ name, url, use, marrow }) => <div key={name} className="py-3">
              <dt className="font-semibold"><a href={url} target="_blank" rel="noreferrer" className="text-action underline">{name}</a></dt>
              <dd className="mt-1 text-sm leading-relaxed text-muted">{use} <strong className="text-ink">With Marrow.</strong> {marrow}</dd>
            </div>)}
          </dl>
        </section>
        <section aria-labelledby="privacy">
          <h2 id="privacy" className="marrow-heading text-3xl">Share only what you choose</h2>
          <p className="mt-3 text-sm leading-relaxed text-muted">The bill and statement comparison live in this browser session. Marrow gives hospitals and insurers no way to access your review. For optional online AI, you can inspect the procedure codes, amounts, and flagged rules before sending. Even without your name, billing codes can reveal information about your care. You can keep AI on-device or use the rules and downloads without AI.</p>
          <p className="mt-3 text-sm leading-relaxed text-muted">Use the portal address on your insurer’s card, official website, or denial notice. When you submit there, your insurer receives the documents you attach. If you get a suspicious call, text, or email, contact the insurer through the number on your card.</p>
        </section>
      </div>
      <footer className="flex flex-wrap gap-x-5 border-t border-rule py-3 text-sm text-action">
        <a href={SITE.github} className="inline-flex min-h-11 items-center underline">GitHub</a>
        <a href={SITE.youtube} className="inline-flex min-h-11 items-center underline">youtube.com</a>
        <a href={SITE.contact} className="inline-flex min-h-11 items-center underline">Email Marrow</a>
      </footer>
    </main>
  );
}
