"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowUpRight, Download, Mail } from "lucide-react";
import type { AI } from "firebase/ai";
import { measure } from "@/lib/firebase/perf";
import { VerifiedPortals } from "./VerifiedPortals";
import { runFeatureCPolicyCrossCheckAndDraft } from "@/lib/ai/hybrid-router";
import { buildPacketMarkdown, type PacketKind } from "@/lib/packets/markdown";
import { buildPacketPdfBytes, triggerFileDownload } from "@/lib/packets/pdf";
import { serializeClaimDocumentToX12 } from "@/lib/parsers/x12";
import { redactClaimDocument } from "@/lib/privacy/redactor";
import type { AiDraftResult, AuditReport, ClaimDocument } from "@/types/marrow";
import { InferenceRouteBadge } from "./InferenceRouteBadge";

function parsePortalUrl(value: string): string | null {
  try {
    const url = new URL(value.trim());
    return url.protocol === "https:" && !url.username && !url.password ? url.href : null;
  } catch {
    return null;
  }
}

const recipients: Record<PacketKind, string> = {
  hospital_dispute: "Billing office",
  insurance_claim: "Insurer",
  insurer_appeal: "Insurer",
  state_regulator: "State insurance department",
};

export function PacketExporter({ claim, report, ai, evidenceLineIds, initialKind, opening, policyClauses, cloudPreview, cloudModelName, onMarkSubmitted }: {
  cloudModelName?: string;
  /** Saves the portal submission to the patient's Firestore checklist. */
  onMarkSubmitted?: () => Promise<void>;
  claim: ClaimDocument;
  report: AuditReport;
  ai: AI | null;
  evidenceLineIds: string[];
  initialKind: PacketKind;
  opening: string;
  policyClauses: string[];
  cloudPreview: string;
}) {
  const [selectedKind, setKind] = useState(initialKind);
  const kind = selectedKind === "state_regulator" && report.countryCode !== "US" ? initialKind : selectedKind;
  const [editedMessages, setEditedMessages] = useState<Partial<Record<PacketKind, string>>>({});
  const setEditedMessage = (value: string) => setEditedMessages(messages => ({ ...messages, [kind]: value }));
  const [draft, setDraft] = useState<AiDraftResult | null>(null);
  const [draftStatus, setDraftStatus] = useState("");
  const [busy, setBusy] = useState(false);
  const draftRequest = useRef(0);
  const [email, setEmail] = useState("");
  const [portal, setPortal] = useState("");
  const [filed, setFiled] = useState(false);
  const [filedNote, setFiledNote] = useState("");

  async function recordSubmission(checked: boolean) {
    setFiled(checked);
    setFiledNote("");
    if (!checked) return;
    if (!onMarkSubmitted) {
      setFiledNote("Marked as submitted. Check your insurer’s confirmation for the official status.");
      return;
    }
    setFiledNote("Saving to your checklist…");
    try {
      await onMarkSubmitted();
      setFiledNote("Saved to your checklist as “Appeal sent”. Update it from the home page when you hear back.");
    } catch {
      setFiledNote("Marked as submitted here, but the checklist couldn’t be saved. Try again when connected.");
    }
  }
  const prose = draft && { insurance_claim: null, hospital_dispute: draft.disputeNarrative, insurer_appeal: draft.appealNarrative, state_regulator: draft.regulatorNarrative }[kind];
  const message = editedMessages[kind] ?? (kind === initialKind ? opening : {
    hospital_dispute: "Please review the following charges and confirm what I owe.",
    insurance_claim: "Please review the attached itemized bill for reimbursement under my plan.",
    insurer_appeal: "Please review how my plan applied coverage to these charges and explain your decision.",
    state_regulator: "Please review how my insurer handled the charges below.",
  }[kind]);
  const isExample = claim.format === "sample";
  const isComplaint = kind === "state_regulator";
  const isNewClaim = kind === "insurance_claim";
  const usesInsurerPortal = isNewClaim || kind === "insurer_appeal";
  const insurerPortal = parsePortalUrl(portal);
  const subject = isNewClaim ? "Request for medical reimbursement" : kind === "insurer_appeal" ? "Request to review my claim" : "Request to review my medical bill";
  const denialLineIds = report.flags.filter(flag => flag.ruleId === "RULE_5_WRONGFUL_DENIAL").flatMap(flag => flag.affectedLineIds);
  const selectedEvidence = isNewClaim ? claim.lineItems.map(line => line.id)
    : (kind === "insurer_appeal" || isComplaint) && denialLineIds.length ? denialLineIds
    : evidenceLineIds;
  const emailIsValid = /^[a-zA-Z0-9._+%-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/.test(email.trim());
  const letterMessage = isComplaint
    ? `I’m asking for help with how my insurer handled this billing issue.\n\n${message}`
    : message;
  const emailEvidence = claim.lineItems
    .filter((line) => selectedEvidence.includes(line.id))
    .map((line) => `Line ${line.lineNumber}: ${line.description || "Billed service"}${line.serviceDate ? ` (${line.serviceDate})` : ""}`);
  const emailBody = [
    "Hello,",
    message.trim(),
    emailEvidence.length ? `${isNewClaim ? "Itemized charges" : "Charges to review"}:\n${emailEvidence.join("\n")}` : "",
    "Please respond in writing with the outcome of your review.",
    "Thank you.",
  ].filter(Boolean).join("\n\n");
  const mailto = `mailto:${encodeURIComponent(email.trim()).replace("%40", "@")}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(emailBody)}`;
  useEffect(() => () => { draftRequest.current += 1; }, []);
  const safeFilename = `marrow-${kind}`;

  async function suggestText() {
    const token = ++draftRequest.current;
    setBusy(true);
    setDraftStatus("Preparing a suggestion…");
    try {
      const result = await measure("marrow_feature_c_cloud", () => runFeatureCPolicyCrossCheckAndDraft(ai, redactClaimDocument(claim).redactedSummary, report, policyClauses, cloudModelName));
      if (token !== draftRequest.current) return;
      setDraft(result.ok && result.result ? result.result : null);
      setDraftStatus(result.ok ? "" : "Online suggestions are unavailable. Your letter is ready to download.");
    } catch {
      if (token === draftRequest.current) setDraftStatus("Online suggestions are unavailable. Your letter is ready to download.");
    } finally {
      if (token === draftRequest.current) setBusy(false);
    }
  }

  return (
    <div className="mt-3 space-y-4 border-t border-rule pt-5">
      <div className="flex flex-wrap items-center gap-3">
        <label htmlFor="letter-recipient" className="text-sm font-medium">What would you like to do?</label>
        <select id="letter-recipient" value={kind} onChange={(event) => {
          setKind(event.target.value as PacketKind);
          setEmail("");
          setFiled(false);
          setFiledNote("");
        }} className="marrow-select max-w-full text-sm" style={{ appearance: "auto", paddingInlineEnd: "1rem" }}>
          <option value="hospital_dispute">Dispute a doctor or hospital bill</option>
          <option value="insurance_claim">Prepare an insurance claim</option>
          <option value="insurer_appeal">Appeal an insurance decision</option>
          {report.countryCode === "US" && <option value="state_regulator">Complain to a U.S. state insurance department</option>}
        </select>
      </div>
      <p className="max-w-[66ch] text-sm leading-relaxed text-muted">
        {{
          insurance_claim: "Prepare your reimbursement packet, then file through your insurer’s official portal or the address on its form.",
          insurer_appeal: "Prepare your appeal, then follow the filing instructions and deadline on the denial notice.",
          hospital_dispute: "Send the draft to the billing office listed on your statement. Include the itemized bill and ask for a written explanation or a corrected statement.",
          state_regulator: "If your insurer hasn’t resolved the issue, describe what happened and include their written response. Download the complaint and use your state department’s filing instructions.",
        }[kind]}
      </p>
      <div>
        <label htmlFor="letter-message" className="text-sm font-medium">{isComplaint ? "What happened" : "Your message"}</label>
        <textarea id="letter-message" rows={5} value={message} onChange={(event) => setEditedMessage(event.target.value)}
          className="mt-1 block w-full resize-y rounded-sm border border-rule bg-paper p-3 text-sm leading-relaxed" />
      </div>
      {!isNewClaim && <div className="text-sm">
        {ai && <details className="mb-1">
          <summary className="w-fit cursor-pointer py-2 text-action">Preview the billing fields sent for wording</summary>
          <pre className="max-h-52 overflow-auto border border-rule bg-paper p-3 text-xs">{cloudPreview}</pre>
        </details>}
        <button type="button" onClick={() => void suggestText()} disabled={!ai || busy}
          className="min-h-11 text-action underline underline-offset-4 disabled:text-muted disabled:no-underline">Suggest wording online</button>
        {!ai && <p className="text-xs text-muted">Online wording is unavailable. You can still edit and download the letter.</p>}
        {ai && policyClauses.length > 0 && <p className="text-xs text-muted">Applied coverage terms are included when you request wording online.</p>}
        {draftStatus && <p role="status" className="text-muted">{draftStatus}</p>}
        {draft && prose && <div className="mt-2 space-y-2">
          <InferenceRouteBadge source={draft.inferenceSource} />
          <p className="whitespace-pre-wrap text-muted">{prose}</p>
          <button type="button" className="min-h-11 text-action hover:underline" onClick={() => setEditedMessage(prose)}>Use this wording</button>
        </div>}
      </div>}
      {!isComplaint && !usesInsurerPortal && (
        <div>
          <label htmlFor="billing-email" className="block text-sm font-medium">{recipients[kind]} email</label>
          <input id="billing-email" type="email" autoComplete="off" value={email} disabled={isExample}
            onChange={(event) => setEmail(event.target.value)} placeholder={isExample ? "Sample bill" : "Email from your bill or the official website"}
            className="mt-1 min-h-11 w-full max-w-md rounded-sm border border-rule bg-paper px-3 text-sm disabled:opacity-70" />
          <p className="mt-1 text-xs leading-relaxed text-muted">{isExample
            ? "You can edit and download this sample. Use your own bill to open an email to your provider or insurer."
            : "Use a verified address. Your email app opens the draft for you to review and send. Add account details or attachments there if needed."}</p>
          {email && !emailIsValid && <p className="mt-1 text-sm text-muted">Enter a single valid email address.</p>}
        </div>
      )}
      <div className="flex flex-wrap items-center gap-3">
        {!isComplaint && !usesInsurerPortal && <a
          href={!isExample && emailIsValid && message.trim() ? mailto : undefined}
          role="link"
          aria-disabled={isExample || !emailIsValid || !message.trim()}
          className={`inline-flex min-h-11 items-center gap-2 rounded-sm px-4 text-sm font-semibold ${!isExample && emailIsValid && message.trim() ? "bg-action text-paper hover:bg-action-hover" : "bg-sheet text-muted"}`}>
          <Mail className="size-4" aria-hidden="true" /> Open email draft
        </a>}
        <button type="button" onClick={() => triggerFileDownload(`${safeFilename}.pdf`, buildPacketPdfBytes(kind, claim, report, letterMessage, selectedEvidence), "application/pdf")}
          className={`inline-flex min-h-11 items-center gap-2 rounded-sm border border-rule px-4 text-sm font-semibold hover:bg-sheet`}>
          <Download className="size-4" aria-hidden="true" /> {isComplaint ? "Download complaint PDF" : isNewClaim ? "Download claim packet PDF" : usesInsurerPortal ? "Download appeal packet PDF" : "Download PDF"}
        </button>
        {isComplaint && <a href="https://content.naic.org/state-insurance-departments" target="_blank" rel="noreferrer"
          className="inline-flex min-h-11 items-center gap-2 rounded-sm bg-action px-4 text-sm font-semibold text-paper hover:bg-action-hover">
          <ArrowUpRight className="size-4" aria-hidden="true" /> Find your state’s filing portal
        </a>}
      </div>
      {usesInsurerPortal && <section className="space-y-3 border-t border-rule pt-4 text-sm" aria-labelledby="portal-checklist">
        <h3 id="portal-checklist" className="font-semibold">File through your insurer</h3>
        <ol className="list-decimal space-y-1 pl-5 text-muted">
          <li>Check the filing deadline and required form on your insurer’s card, website, or notice.</li>
          <li>{isNewClaim ? "Have your signed claim form, itemized bill and proof of payment if required." : "Have your denial notice or explanation of benefits and supporting records."} Include the Marrow PDF where accepted.</li>
          <li>Open the official portal, review the attachments, submit there, and save your confirmation number.</li>
        </ol>
        {isExample ? <p className="text-muted">This packet is for a fictional patient. Use your own bill to practice the portal handoff.</p> : <div className="space-y-2">
          <label htmlFor="insurer-portal" className="block font-medium">Official portal URL from your insurer</label>
          <input id="insurer-portal" type="url" autoComplete="off" value={portal} onChange={(event) => setPortal(event.target.value)}
            placeholder="https://" className="min-h-11 w-full max-w-md rounded-sm border border-rule bg-paper px-3" />
          {portal.trim() && !insurerPortal && <p className="text-muted">Enter the HTTPS address shown by your insurer.</p>}
          {insurerPortal && <p><a href={insurerPortal} target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center gap-2 text-action underline">
            Open insurer portal <ArrowUpRight className="size-4" aria-hidden="true" />
          </a></p>}
          <label className="flex w-fit items-start gap-2"><input type="checkbox" checked={filed} onChange={(event) => void recordSubmission(event.target.checked)} className="mt-1 accent-action" /> I submitted it in my insurer’s portal.</label>
          {filedNote && <p role="status" className="text-muted">{filedNote}</p>}
        </div>}
        {report.countryCode === "US" && !isNewClaim && <VerifiedPortals compact />}
      </section>}
      {isComplaint && <p className="text-xs text-muted">Open your state’s complaint form and attach the PDF when requested.</p>}
      <details className="text-sm">
        <summary className="cursor-pointer py-2 text-muted">Other options</summary>
        <div className="flex flex-wrap items-center gap-3">
          <button type="button" className="min-h-11 text-action hover:underline" onClick={() => triggerFileDownload(`${safeFilename}.md`, buildPacketMarkdown(kind, claim, report, letterMessage), "text/markdown;charset=utf-8")}>Download Markdown</button>
          {claim.x12Meta && <button type="button" className="min-h-11 text-action hover:underline" onClick={() => triggerFileDownload("marrow-claim.x12", serializeClaimDocumentToX12(claim), "text/plain;charset=utf-8")}>Download claim file</button>}
        </div>
      </details>
    </div>
  );
}
