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

const stages = [
  {
    title: "Read your bill",
    device: "PDF or photo → itemized charges",
    service: "Hosting + AI Logic",
    detail: "Firebase Hosting delivers the app and OCR files. On supported Chrome devices, Firebase AI Logic can use Gemini Nano in device-only mode to read the bill. The browser can also extract PDF text or scan the image with local OCR.",
  },
  {
    title: "Check the charges",
    device: "Charges + public datasets → findings",
    service: "Hosted datasets + Remote Config",
    detail: "Marrow checks for duplicate charges, code pairs typically billed together, rates above published benchmarks, and insurer denial codes. The browser runs the checks against dated public snapshots. Remote Config sets the rate flag threshold. Firestore can provide a public dataset release record, with a bundled record available as a fallback.",
  },
  {
    title: "Explain the findings",
    device: "Findings → questions you can ask",
    service: "AI Logic + App Check",
    detail: "Marrow can explain findings locally. If you allow online fallback, the browser validates a summary of billing codes, amounts and flagged rules. AI Logic prefers Gemini Nano and can fall back to cloud Gemini. App Check verifies requests to the cloud service.",
  },
  {
    title: "Prepare your response",
    device: "Findings → editable letter and PDF",
    service: "Optional cloud wording",
    detail: "You can draft and download a packet in the browser. If you request online wording, the same privacy check limits what is sent to AI Logic in cloud-only mode. Remote Config can disable cloud help. You choose what to send through the billing office or insurer’s official channel.",
  },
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
        <figure aria-labelledby="flow">
          <h2 id="flow" className="marrow-heading text-3xl">From bill to response</h2>
          <figcaption className="mt-2 max-w-[66ch] text-sm leading-relaxed text-muted">
            Follow the arrows down through your review. Open a Firebase step to see what it handles and what stays in your browser.
          </figcaption>
          <div className="mt-5 hidden grid-cols-[minmax(0,1fr)_2rem_minmax(0,1fr)] gap-x-3 text-sm font-semibold text-action sm:grid">
            <p>In your browser</p><span /><p>Firebase and data</p>
          </div>
          <ol className="mt-2">
            {stages.map(({ title, device, service, detail }, index) => (
              <li key={title} className="grid items-start gap-x-3 sm:grid-cols-[minmax(0,1fr)_2rem_minmax(0,1fr)]">
                <div className="border border-rule border-l-4 border-l-brand bg-sheet px-4 py-3">
                  <h3 className="font-semibold">{title}</h3>
                  <p className="mt-1 text-sm text-muted">{device}</p>
                </div>
                <span aria-hidden="true" className="hidden self-start pt-4 text-center text-xl text-action sm:block">↔</span>
                <details className="ml-4 border-l border-rule bg-paper pl-3 sm:ml-0 sm:border sm:pl-0">
                  <summary className="cursor-pointer px-3 py-3 text-sm font-medium text-action">{service}</summary>
                  <div className="px-3 pb-3 text-sm leading-relaxed text-muted">
                    <p>{detail}</p>
                    {index === 1 && <a href="#datasets" className="mt-2 inline-block text-action underline underline-offset-4">See dataset sources</a>}
                  </div>
                </details>
                {index < stages.length - 1 && <span aria-hidden="true" className="block py-1 pl-5 text-xl leading-none text-brand sm:col-span-3">↓</span>}
              </li>
            ))}
          </ol>
        </figure>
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
        <a href={SITE.youtube} className="inline-flex min-h-11 items-center underline">YouTube</a>
        <a href={SITE.contact} className="inline-flex min-h-11 items-center underline">Email Marrow</a>
      </footer>
    </main>
  );
}
