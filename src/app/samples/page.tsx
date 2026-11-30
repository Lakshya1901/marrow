import type { Metadata } from "next";
import Link from "next/link";
import { Download, ExternalLink } from "lucide-react";
import manifest from "../../../public/samples/manifest.json";
import samplePolicies from "@/data/sample-policies.json";
import { SiteHeader } from "@/components/SiteHeader";
import { formatBillAmount } from "@/lib/bill-totals";

export const metadata: Metadata = {
  title: "Sample bills | Marrow",
  description: "Download realistic, fictional medical bills and insurer statements to test Marrow, or open one in a click.",
};

const ruleLabels: Record<string, string> = {
  RULE_1_DUPLICATE_CHARGE: "Possible duplicate",
  RULE_2_BENCHMARK_SPIKE: "Above published rate",
  RULE_3_NCCI_UNBUNDLING: "Charges that belong together",
  RULE_4_ER_ACUITY_MISMATCH: "ER level question",
  RULE_5_WRONGFUL_DENIAL: "Denied claim",
};

function savingsText(minor: number | null, currency: string) {
  return minor == null ? "No savings estimate" : `${formatBillAmount(minor, currency)} potential savings`;
}

export default function SamplesPage() {
  return (
    <main className="mx-auto min-h-screen w-full max-w-5xl px-5 sm:px-10">
      <SiteHeader current="samples" />
      <div className="py-8 sm:py-12">
        <header className="border-t-2 border-brand bg-sheet p-6 sm:p-8">
          <h1 className="marrow-heading text-4xl sm:text-5xl">Sample bills</h1>
          <p className="mt-3 max-w-[64ch] leading-relaxed text-muted">
            Realistic hospital statements and insurer statements for fictional patients. Download one and upload it with
            <strong className="font-semibold text-ink"> Check my bill</strong>, or open it in Marrow in one click. Both go through the same reader that handles your own bill.
          </p>
          <p className="mt-3 text-sm text-muted">Every facility, patient and insurer here is invented. Each expected result below is checked by an automated test on every change.</p>
        </header>

        <ul className="mt-8 grid gap-5 md:grid-cols-2">
          {manifest.map((sample) => {
            const coverage = sample.coverageClauseId ? samplePolicies.find((policy) => policy.id === sample.coverageClauseId) : null;
            const primary = sample.files[0];
            return (
              <li key={sample.id} id={sample.id} className="flex flex-col border border-rule bg-paper">
                <div className="flex gap-4 border-b border-rule p-4">
                  {sample.thumbnail && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={sample.thumbnail} alt={`First page of the ${sample.title.toLowerCase()} sample`} width={96} height={124}
                      className="h-[124px] w-[96px] shrink-0 border border-rule bg-white object-cover object-top" loading="lazy" />
                  )}
                  <div className="min-w-0">
                    <h2 className="text-lg font-semibold leading-snug">{sample.title}</h2>
                    <p className="mt-1 text-sm leading-relaxed text-muted">{sample.story}</p>
                  </div>
                </div>
                <div className="flex flex-1 flex-col gap-3 p-4 text-sm">
                  <ul className="flex flex-wrap gap-1.5" aria-label="What this sample tests">
                    {sample.tests.map((test) => <li key={test} className="rounded-full bg-sheet px-2.5 py-1 text-xs font-medium text-action">{test}</li>)}
                  </ul>
                  <p>
                    <span className="font-medium">Expected: </span>
                    {savingsText(sample.expected.potentialSavingsMinor, sample.expected.currency)}
                    {sample.expected.ruleIds.length ? ` · ${sample.expected.ruleIds.map((id) => ruleLabels[id]).join(", ")}` : " · no issues found"}
                  </p>
                  {coverage && sample.expectedWithCoverage && (
                    <p className="text-muted">
                      Then open <em>Insurance policy clause</em>, tick “{coverage.title}” and apply it. The estimate becomes {savingsText(sample.expectedWithCoverage.potentialSavingsMinor, sample.expected.currency).replace(" potential savings", "")}.
                    </p>
                  )}
                  <div className="mt-auto flex flex-wrap items-center gap-x-4 gap-y-2 pt-2">
                    <Link href={`/?sample=${encodeURIComponent(primary.path)}`} className="inline-flex min-h-11 items-center gap-2 rounded-sm bg-action px-4 font-semibold text-paper hover:bg-action-hover">
                      <ExternalLink className="size-4" aria-hidden="true" /> Open in Marrow
                    </Link>
                    {sample.files.map((file) => (
                      <a key={file.path} href={file.path} download className="inline-flex min-h-11 items-center gap-1.5 font-medium text-action underline underline-offset-4">
                        <Download className="size-4" aria-hidden="true" /> {file.label}
                      </a>
                    ))}
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      </div>
    </main>
  );
}
