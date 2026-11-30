const options = ["Marrow", "Cloud chatbots", "Goodbill", "CMS guides", "Dollar For"];
const comparison = [
  ["Original bill", "Stays on device", "Upload and retention vary", "Service intake", "Patient reads the guide", "Assistance screening intake"],
  ["Billing calculations", "Integer minor-unit rules", "Generated answers need checking", "Advocacy team review", "Explains how to check", "Assistance eligibility"],
  ["Continuity", "Optional anonymous checklist", "Product-specific history", "Case follow-up", "Patient-managed", "Application support"],
];

export function ToolComparison() {
  return <section aria-labelledby="comparison">
    <h2 id="comparison" className="marrow-heading text-3xl">How Marrow compares</h2>
    <p className="mt-2 text-sm text-muted">Marrow next to cloud chatbots, advocacy services, official guides and assistance programs.</p>
    <div className="mt-3 overflow-x-auto" tabIndex={0} role="region" aria-label="Comparison table, scroll for more columns">
      <table className="w-full min-w-[42rem] table-fixed text-left text-sm">
        <thead className="border-b border-rule"><tr><th scope="col" className="py-2 pr-2">Capability</th>{options.map((option) =>
          <th scope="col" className="py-2 pr-2" key={option}>{option}</th>)}</tr></thead>
        <tbody className="divide-y divide-rule">{comparison.map(([capability, ...values]) => <tr key={capability}>
          <th scope="row" className="py-3 pr-2 align-top">{capability}</th>
          {values.map((value, index) => <td key={options[index]} className="py-3 pr-2 align-top">{value}</td>)}
        </tr>)}</tbody>
      </table>
    </div>
  </section>;
}
