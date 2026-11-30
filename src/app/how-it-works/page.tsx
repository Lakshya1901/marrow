import { VerifiedPortals } from "@/components/VerifiedPortals";
import { ToolComparison } from "@/components/ToolComparison";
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

const architecture = [
  {
    title: "Your browser",
    summary: "Original bill → local review",
    nodes: [
      ["Read the bill", "Extract text from a PDF or use local OCR. On supported Chrome devices, Firebase AI Logic can also run Gemini Nano on your device."],
      ["Check the charges", "Local rules use public rate snapshots, coding edits, and denial codes. You can enter the amounts shown on your insurer’s statement to compare them."],
      ["Preview the summary", "Before requesting online AI help, you can inspect the validated billing codes, amounts, and findings that would be sent."],
    ],
  },
  {
    title: "Firebase",
    summary: "App delivery, settings, and optional AI",
    nodes: [
      ["Hosting", "Delivers the app, OCR files, and public dataset snapshots to your browser."],
      ["Remote Config", "Sets the rate flag threshold and can disable online AI help."],
      ["Firestore", "Can supply the public dataset release record. A bundled copy is available in the app."],
      ["App Check → AI Logic", "App Check protects cloud requests. If you choose online help, AI Logic can fall back to cloud Gemini for explanations or use it for letter wording."],
    ],
  },
  {
    title: "Official filing channel",
    summary: "Editable letter and PDF → insurer or hospital",
    nodes: [
      ["Review and submit", "Edit and download your packet in the browser. You choose what to attach and send through your insurer’s or hospital’s official channel."],
    ],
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
          <p className="mt-3 max-w-[60ch] leading-relaxed text-muted">Your original bill stays in your browser. Firebase delivers the app and its public reference data, and can help explain findings when you request it.</p>
        </header>
        <div className="flex flex-wrap gap-x-5 gap-y-2 text-sm text-action">
          <a className="underline underline-offset-4" href={`${SITE.github}/blob/main/docs/how-it-works.md`}>Read full architecture &amp; diagrams on GitHub →</a>
          <Link className="underline underline-offset-4" href="/firebase-logic">Inspect Firebase runtime</Link>
        </div>
        <figure aria-labelledby="architecture">
          <h2 id="architecture" className="marrow-heading text-3xl">Architecture</h2>
          <figcaption className="mt-2 text-sm text-muted">Select any item to see what it handles.</figcaption>
          <div className="mt-5 grid items-start gap-4 sm:grid-cols-2">
            {architecture.map(({ title, summary, nodes }, index) => (
              <div key={title} className={index === 2 ? "sm:col-span-2" : undefined}>
                {index === 1 && <div className="mb-3 space-y-1 text-sm text-action">
                  <p>Firebase → browser. Firebase delivers the app, public data, and settings to your browser.</p>
                  <p>Browser → Firebase. Your browser sends a validated summary when you request online help.</p>
                </div>}
                {index === 2 && <p className="mb-3 text-sm text-action">↓ Browser → official filing channel</p>}
                <section className="border border-rule border-t-2 border-t-brand bg-sheet p-4">
                  <h3 className="font-semibold">{title}</h3>
                  <p className="mt-1 text-sm text-muted">{summary}</p>
                  <div className="mt-3 divide-y divide-rule border-t border-rule">
                    {nodes.map(([label, description]) => (
                      <details key={label}>
                        <summary className="cursor-pointer py-2 text-sm font-medium text-action">{label}</summary>
                        <p className="pb-3 text-sm leading-relaxed text-muted">{description}</p>
                      </details>
                    ))}
                  </div>
                </section>
              </div>
            ))}
          </div>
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
        <section aria-labelledby="filing-links">
          <h2 id="filing-links" className="marrow-heading mb-3 text-3xl">Official filing guides</h2>
          <VerifiedPortals />
        </section>
        <ToolComparison />
      </div>
      <footer className="flex flex-wrap gap-x-5 border-t border-rule py-3 text-sm text-action">
        <a href={SITE.github} className="inline-flex min-h-11 items-center underline">GitHub</a>
        <a href={SITE.youtube} className="inline-flex min-h-11 items-center underline">YouTube</a>
        <a href={SITE.contact} className="inline-flex min-h-11 items-center underline">Email Marrow</a>
      </footer>
    </main>
  );
}
