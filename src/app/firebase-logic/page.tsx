import type { Metadata } from "next";
import { ArchitectureDiagram, type DiagramSpec } from "@/components/ArchitectureDiagram";
import { FirebaseArchitectureView } from "@/components/FirebaseArchitectureView";
import { JudgingTable, MethodologyTable } from "@/components/MethodologyTable";
import { RouteLab } from "@/components/RouteLab";
import { SiteHeader } from "@/components/SiteHeader";
import { ToolComparison } from "@/components/ToolComparison";
import carcRarc from "@/data/carc-rarc.json";
import ncci from "@/data/ncci-pairs.json";
import { getAllAvailableSchedules } from "@/lib/pricing/schedule-registry";
import { ruleLabels } from "@/lib/rule-labels";
import { SITE } from "@/lib/site";

export const metadata: Metadata = {
  title: "Firebase logic | Marrow",
  description: "Working methodology: how Marrow uses Firebase AI Logic hybrid inference, App Check, Remote Config and Firestore to check a medical bill on the device.",
};

const innovations = [
  ["Sensitivity-tiered routing", "The raw bill, de-identified findings and letter wording each get their own inference mode, matched to how sensitive the data is."],
  ["AI explains, rules calculate", "Every amount and flag comes from the rules engine. The model only puts findings into plain words."],
  ["Consent before any byte leaves", "A payload preview comes first. Cloud help is off until the patient agrees and Remote Config allows it."],
];

const diagrams: DiagramSpec[] = [
  {
    name: "system-architecture", title: "System architecture", width: 1315, height: 745,
    alt: "Block diagram. The patient's browser holds the PDF parser, local OCR, Gemini Nano, the rules engine and the letter packet. Firebase provides Hosting, Remote Config, App Check, AI Logic, Firestore, Anonymous Auth and Performance Monitoring. The packet goes to the official insurer or hospital filing channel.",
    caption: "The browser parses, reads and audits the bill. Firebase gets only consented findings, checklist fields and durations.",
  },
  {
    name: "sensitivity-routing", title: "Sensitivity routing", width: 796, height: 1211,
    alt: "Flowchart. The raw bill goes to ONLY_ON_DEVICE, then the rules engine, then de-identification and a privacy validator. If the validator fails, the cloud call is blocked. If it passes, PREFER_ON_DEVICE explains findings on the device, or in the cloud only if Nano is unavailable and the patient consented. ONLY_IN_CLOUD suggests letter wording, which the patient edits.",
    caption: "The mode follows the data. A failed privacy check stops the call before it reaches the SDK.",
  },
  {
    name: "review-sequence", title: "Review sequence", width: 1147, height: 945,
    alt: "Sequence diagram. The patient uploads a bill. The browser parses it, Gemini Nano reads it, the rules engine audits it, and Nano explains the findings. After consent, de-identified findings go to Firebase AI Logic with an App Check token. The patient edits the letter, downloads the packet and saves a checklist to Firestore.",
    caption: "One review from upload to saved checklist.",
  },
  {
    name: "data-boundary", title: "Data boundary", width: 861, height: 620,
    alt: "Diagram of three data zones. Stays on the device: the original file, names and IDs, insurer amounts and letter edits. Sent to AI Logic after consent: country, currency, line numbers with codes, and findings. Saved to Firestore on request: a fixed checklist with title, currency, savings, country, rule IDs, line count, status and time.",
    caption: "The field names are the real ones in the code, and the validator rejects anything else.",
  },
];

const rules = Object.entries({
  RULE_1_DUPLICATE_CHARGE: "The same code on the same date is billed twice without a repeat-procedure modifier (59, 76 or 91).",
  RULE_2_BENCHMARK_SPIKE: "A charge is above the matching public rate by the Remote Config multiplier (3× by default).",
  RULE_3_NCCI_UNBUNDLING: "A code pair that CMS coding edits say belong together is billed separately.",
  RULE_4_ER_ACUITY_MISMATCH: "A level 4 or 5 ER visit (99284, 99285) is paired only with low-acuity diagnoses on a US bill.",
  RULE_5_WRONGFUL_DENIAL: "An insurer denial code may conflict with the coverage terms you selected. It needs diagnosis codes and a clause first.",
}) as Array<[keyof typeof ruleLabels, string]>;

const sourceLink = "text-action underline underline-offset-4";

export default function FirebaseLogicPage() {
  const schedules = getAllAvailableSchedules();
  return <main className="mx-auto min-h-screen w-full max-w-5xl px-4 sm:px-10">
    <SiteHeader current="firebase" />
    <div className="space-y-12 py-8 sm:py-12">
      <section aria-labelledby="summary" className="border-t-2 border-brand bg-sheet p-5 sm:p-8">
        <h1 id="summary" className="marrow-heading text-4xl sm:text-6xl">Firebase logic</h1>
        <p className="mt-1 text-lg text-muted">Working methodology</p>
        <p className="mt-4 max-w-[68ch] leading-relaxed">Marrow checks a hospital or insurance bill for billing errors on the patient&rsquo;s device. It is built for US patients with a confusing bill.</p>
        <p className="mt-2 max-w-[68ch] leading-relaxed">Sensitivity-tiered hybrid routing with Firebase AI Logic: the raw bill is read only on the device, de-identified findings prefer the device with consented cloud fallback, and only letter wording goes to the cloud.</p>
      </section>

      <section id="methodology" aria-labelledby="methodology-title" className="scroll-mt-6">
        <h2 id="methodology-title" className="marrow-heading text-3xl">What Firebase changed</h2>
        <MethodologyTable />
        <h3 id="judges" className="mt-8 scroll-mt-6 text-xl font-semibold">For judges: where to see each criterion</h3>
        <div className="mt-2"><JudgingTable /></div>
      </section>

      <section id="innovation" aria-labelledby="innovation-title" className="scroll-mt-6">
        <h2 id="innovation-title" className="marrow-heading text-3xl">Our innovation</h2>
        <ul className="mt-4 grid gap-4 md:grid-cols-3">
          {innovations.map(([title, text]) => <li key={title} className="border border-rule border-t-2 border-t-brand bg-sheet p-4">
            <h3 className="font-semibold">{title}</h3>
            <p className="mt-1 text-sm leading-relaxed text-muted">{text}</p>
          </li>)}
        </ul>
      </section>

      <section id="runtime" aria-labelledby="runtime-title" className="scroll-mt-6 space-y-4">
        <div>
          <h2 id="runtime-title" className="marrow-heading text-3xl">Live runtime</h2>
          <p className="mt-2 max-w-[65ch] text-sm leading-relaxed text-muted">What this browser is using right now. A green dot is active or verified, grey is the local default, amber is unavailable. Each status also says so in words.</p>
        </div>
        <FirebaseArchitectureView />
      </section>

      <section id="route-lab" aria-labelledby="route-lab-title" className="scroll-mt-6">
        <h2 id="route-lab-title" className="marrow-heading mb-3 text-3xl">Route lab</h2>
        <RouteLab />
      </section>

      <section id="diagrams" aria-labelledby="diagrams-title" className="scroll-mt-6 space-y-6">
        <div>
          <h2 id="diagrams-title" className="marrow-heading text-3xl">Architecture diagrams</h2>
          <p className="mt-2 max-w-[65ch] text-sm leading-relaxed text-muted">Drawn from the same Mermaid sources in <code className="rounded-sm bg-sheet px-1">docs/diagrams</code> that GitHub renders. Select a diagram to open it full size.</p>
        </div>
        {diagrams.map((diagram) => <ArchitectureDiagram key={diagram.name} {...diagram} />)}
      </section>

      <section id="data" aria-labelledby="data-title" className="scroll-mt-6 space-y-6">
        <div>
          <h2 id="data-title" className="marrow-heading text-3xl">Data and rules</h2>
          <p className="mt-2 max-w-[65ch] text-sm leading-relaxed text-muted">The example bills, insurance statement and policy examples are fictional. Published rates cover selected codes, dates and jurisdictions. A public rate supports a question about a charge. Your insurer&rsquo;s statement and plan decide what applies to you.</p>
        </div>
        <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Datasets, scroll for more columns">
          <table className="w-full min-w-[25rem] border-collapse text-left text-sm">
            <caption className="sr-only">Datasets behind each check</caption>
            <thead className="border-b border-rule"><tr><th scope="col" className="py-2 pr-3">Source</th><th scope="col" className="py-2 pr-3">Release or scope</th><th scope="col" className="py-2 text-right">Rows</th></tr></thead>
            <tbody className="divide-y divide-rule">
              {schedules.map((schedule) => <tr key={`${schedule.countryCode}:${schedule.releaseId}`}>
                <th scope="row" className="py-2 pr-3 font-medium"><a href={schedule.sourceUrl} target="_blank" rel="noreferrer" className={sourceLink}>{schedule.scheduleName}</a></th>
                <td className="py-2 pr-3">{schedule.countryCode} · {schedule.releaseId}</td><td className="py-2 text-right tabular-nums">{schedule.rates.length}</td>
              </tr>)}
              <tr><th scope="row" className="py-2 pr-3 font-medium"><a href="https://www.cms.gov/medicare/coding-billing/national-correct-coding-initiative-ncci-edits" target="_blank" rel="noreferrer" className={sourceLink}>CMS NCCI</a></th><td className="py-2 pr-3">Selected code pairs</td><td className="py-2 text-right tabular-nums">{ncci.length}</td></tr>
              <tr><th scope="row" className="py-2 pr-3 font-medium"><a href="https://x12.org/codes" target="_blank" rel="noreferrer" className={sourceLink}>X12 remittance codes</a></th><td className="py-2 pr-3">Selected adjustment and remark codes</td><td className="py-2 text-right tabular-nums">{carcRarc.length}</td></tr>
            </tbody>
          </table>
        </div>
        <a href={`${SITE.github}/tree/main/src/data`} target="_blank" rel="noreferrer" className={`inline-flex min-h-11 items-center text-sm ${sourceLink}`}>Browse the datasets and fictional examples</a>
        <div>
          <h3 className="text-xl font-semibold">The five audit rules</h3>
          <dl className="mt-3 divide-y divide-rule border-y border-rule text-sm">
            {rules.map(([id, text]) => <div key={id} className="grid gap-1 py-3 sm:grid-cols-[14rem_1fr] sm:gap-4">
              <dt className="font-semibold">{ruleLabels[id]}</dt><dd className="leading-relaxed">{text}</dd>
            </div>)}
          </dl>
        </div>
      </section>

      <ToolComparison />
    </div>
  </main>;
}
