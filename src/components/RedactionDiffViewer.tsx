import type { RedactionDiff, RedactionDiffEntry } from "@/types/marrow";

const fieldLabels: Record<RedactionDiffEntry["category"], string> = {
  patient_name: "Name",
  dob: "Date of birth",
  ssn: "Social Security number",
  phone: "Phone number",
  email: "Email address",
  address: "Street address",
  member_id: "Member ID",
  policy_id: "Policy ID",
  account_id: "Account ID",
};

export function RedactionDiffViewer({ diff }: { diff: RedactionDiff }) {
  if (!diff.entries.length) {
    return <p className="my-3 text-sm text-muted">No personal details were detected on this bill.</p>;
  }

  return (
    <details className="mb-4 text-sm">
      <summary className="w-fit cursor-pointer py-2 font-medium">See what was removed</summary>
      <ul aria-label="Personal details removed" className="divide-y divide-rule border-y border-rule">
        {diff.entries.map((entry) => (
          <li key={entry.id} className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)] gap-x-3 gap-y-1 py-2.5">
            <span>{fieldLabels[entry.category]}</span>
            <span className="min-w-0 text-muted">
              {entry.beforePreview} <span aria-hidden="true">→</span>{" "}
              <code className="wrap-anywhere">{entry.afterToken}</code>
            </span>
          </li>
        ))}
      </ul>
    </details>
  );
}
