"use client";

import { useState, type FormEvent } from "react";
import { formatBillAmount, parseStatementAmount, type InsuranceStatement } from "@/lib/bill-totals";
import { SITE } from "@/lib/site";

export function InsuranceComparison({ currency, hospitalShare, hospitalShareFromBill, statement, onChange }: {
  currency: string;
  hospitalShare: number | null;
  hospitalShareFromBill: number | null;
  statement: InsuranceStatement;
  onChange: (comparison: InsuranceStatement, hospitalShare: number | null) => void;
}) {
  const [hospital, setHospital] = useState("");
  const [insurer, setInsurer] = useState("");
  const [paid, setPaid] = useState("");
  const [matched, setMatched] = useState(false);
  const [error, setError] = useState("");
  const amount = (minor: number) => formatBillAmount(minor, currency);
  const insuranceShare = statement.confirmed ? statement.patientShareMinor : null;
  const comparison = hospitalShare != null && insuranceShare != null
    ? { hospitalShare, insuranceShare, difference: hospitalShare - insuranceShare }
    : null;

  function compare(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fromHospital = hospitalShareFromBill ?? parseStatementAmount(hospital, currency);
    const fromInsurer = parseStatementAmount(insurer, currency);
    const insurerPaid = paid.trim() ? parseStatementAmount(paid, currency) : null;
    if (fromHospital == null || fromInsurer == null || (paid.trim() && insurerPaid == null)) {
      setError("Enter each amount as shown on the statement, such as 530.00.");
      return;
    }
    setError("");
    onChange({ patientShareMinor: fromInsurer, paidMinor: insurerPaid, confirmed: true }, fromHospital);
  }

  return (
    <section className="my-6 border-y border-rule py-5" aria-labelledby="insurance-comparison">
      <h2 id="insurance-comparison" className="marrow-heading text-2xl">What the hospital and insurer say you owe</h2>
      {comparison && (
        <div className="mt-4 grid gap-x-8 gap-y-4 sm:grid-cols-[minmax(0,1fr)_auto]" aria-live="polite">
          <div className="space-y-3">
            {[
              { label: "Hospital asks for", value: comparison.hospitalShare, color: "bg-brand" },
              { label: "Insurer says you owe", value: comparison.insuranceShare, color: "bg-[#71866d]" },
            ].map(({ label, value, color }) => (
              <div key={label}>
                <p className="flex flex-wrap items-baseline justify-between gap-x-3 text-sm text-muted">
                  {label}<strong className="font-medium tabular-nums text-ink">{amount(value)}</strong>
                </p>
                <div className="mt-1 h-3 overflow-hidden rounded-sm bg-sheet" aria-hidden="true">
                  <div className={`h-full ${color}`} style={{ width: `${value / Math.max(1, comparison.hospitalShare, comparison.insuranceShare) * 100}%` }} />
                </div>
              </div>
            ))}
          </div>
          <div className="self-center sm:border-l sm:border-rule sm:pl-6">
            <p className="text-sm text-muted">{comparison.difference > 0 ? "Hospital asks for more by" : comparison.difference < 0 ? "Hospital asks for less by" : "Difference"}</p>
            <p className="marrow-amount text-3xl text-brand">{amount(Math.abs(comparison.difference))}</p>
          </div>
        </div>
      )}
      {comparison && <p className="mt-3 text-sm text-muted">
        {comparison.difference > 0 ? "Ask the billing office to reconcile the two amounts and confirm your balance in writing." : comparison.difference < 0 ? "Check for payments or adjustments posted after the insurer issued its statement." : "The two amounts match. You can still review individual charges."}
      </p>}
      <details className="mt-3 text-sm">
        <summary className="w-fit cursor-pointer py-2 font-medium text-action">{comparison == null ? "Compare with your insurance statement" : "Enter different statement amounts"}</summary>
        <p className="mb-3 max-w-[65ch] text-muted">Use the latest Explanation of Benefits (EOB) for the same visit and charges. This comparison stays in this browser session.</p>
        <form className="max-w-xl space-y-3" onSubmit={compare}>
          {hospitalShareFromBill == null && <label className="block font-medium">
            What the hospital says you owe
            <input required inputMode="decimal" autoComplete="off" value={hospital} onChange={(event) => setHospital(event.target.value)} className="mt-1 block min-h-11 w-full rounded-sm border border-rule bg-paper px-3" />
          </label>}
          <label className="block font-medium">
            What the insurer says you owe
            <input required inputMode="decimal" autoComplete="off" value={insurer} onChange={(event) => setInsurer(event.target.value)} className="mt-1 block min-h-11 w-full rounded-sm border border-rule bg-paper px-3" />
          </label>
          <label className="block font-medium">
            Amount insurance actually paid (optional)
            <input inputMode="decimal" autoComplete="off" value={paid} onChange={(event) => setPaid(event.target.value)} className="mt-1 block min-h-11 w-full rounded-sm border border-rule bg-paper px-3" />
          </label>
          <label className="flex items-start gap-2"><input required type="checkbox" checked={matched} onChange={(event) => setMatched(event.target.checked)} className="mt-1 accent-action" /> These statements refer to the same visits or services and use the same currency.</label>
          <button type="submit" className="min-h-11 rounded-sm border border-rule px-4 font-medium text-action hover:bg-sheet">Compare amounts</button>
          <a href={SITE.cmsEob} target="_blank" rel="noreferrer" className="ml-3 text-action underline">How to read an EOB</a>
          {error && <p role="alert" className="text-brand">{error}</p>}
        </form>
      </details>
    </section>
  );
}
