"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowUpRight, ChevronDown, Download, Mail } from "lucide-react";
import type { AI } from "firebase/ai";
import { runFeatureCPolicyCrossCheckAndDraft } from "@/lib/ai/hybrid-router";
import { buildPacketMarkdown, type PacketKind } from "@/lib/packets/markdown";
import { buildPacketPdfBytes, triggerFileDownload } from "@/lib/packets/pdf";
import { serializeClaimDocumentToX12 } from "@/lib/parsers/x12";
import { redactClaimDocument } from "@/lib/privacy/redactor";
import type { AiDraftResult, AuditReport, ClaimDocument } from "@/types/marrow";
import { InferenceRouteBadge } from "./InferenceRouteBadge";

const recipients: Record<PacketKind, string> = {
  hospital_dispute: "Billing office",
  insurer_appeal: "Insurer",
  state_regulator: "State insurance department",
};

export function PacketExporter({ claim, report, ai, evidenceLineIds, initialKind, opening, policyClauses }: {
  claim: ClaimDocument;
  report: AuditReport;
  ai: AI | null;
  evidenceLineIds: string[];
  initialKind: PacketKind;
  opening: string;
  policyClauses: string[];
}) {
  const [selectedKind, setKind] = useState(initialKind);
  const kind = selectedKind === "state_regulator" && report.countryCode !== "US" ? initialKind : selectedKind;
  const [editedMessage, setEditedMessage] = useState<string | null>(null);
  const [draft, setDraft] = useState<AiDraftResult | null>(null);
  const [draftStatus, setDraftStatus] = useState("");
  const [busy, setBusy] = useState(false);
  const draftRequest = useRef(0);
  const [email, setEmail] = useState("");
  const prose = draft && { hospital_dispute: draft.disputeNarrative, insurer_appeal: draft.appealNarrative, state_regulator: draft.regulatorNarrative }[kind];
  const message = editedMessage ?? prose ?? (kind === initialKind ? opening : {
    hospital_dispute: "Please review the following charges and confirm what I owe.",
    insurer_appeal: "Please review how my plan applied coverage to these charges and explain your decision.",
    state_regulator: "Please review how my insurer handled the charges below.",
  }[kind]);
  const isExample = claim.format === "sample";
  const isComplaint = kind === "state_regulator";
  const subject = kind === "insurer_appeal" ? "Request to review my claim" : "Request to review my medical bill";
  const emailIsValid = /^[a-zA-Z0-9._+%-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/.test(email.trim());
  const letterMessage = isComplaint
    ? `I’m asking for help with how my insurer handled this billing issue.\n\n${message}`
    : message;
  const emailEvidence = claim.lineItems
    .filter((line) => evidenceLineIds.includes(line.id))
    .map((line) => `Line ${line.lineNumber}: ${line.description || "Billed service"}${line.serviceDate ? ` (${line.serviceDate})` : ""}`);
  const emailBody = [
    "Hello,",
    message.trim(),
    emailEvidence.length ? `Charges to review:\n${emailEvidence.join("\n")}` : "",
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
      const result = await runFeatureCPolicyCrossCheckAndDraft(ai, redactClaimDocument(claim).redactedSummary, report, policyClauses);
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
        <label htmlFor="letter-recipient" className="text-sm font-medium">Who should review this?</label>
        <span className="relative inline-block"><select id="letter-recipient" value={kind} onChange={(event) => {
          setKind(event.target.value as PacketKind);
          setEmail("");
        }} className="marrow-select text-sm">
          <option value="hospital_dispute">{recipients.hospital_dispute}</option>
          <option value="insurer_appeal">{recipients.insurer_appeal}</option>
          {report.countryCode === "US" && <option value="state_regulator">State insurance complaint</option>}
        </select><ChevronDown className="marrow-select-icon" aria-hidden="true" /></span>
      </div>
      {isComplaint && <p className="max-w-[66ch] text-sm leading-relaxed text-muted">If your insurer hasn’t resolved the issue, prepare a complaint for the state insurance department. Add what happened when you contacted your insurer, including any written response.</p>}
      <div>
        <label htmlFor="letter-message" className="text-sm font-medium">{isComplaint ? "What happened" : "Your message"}</label>
        <textarea id="letter-message" rows={5} value={message} onChange={(event) => setEditedMessage(event.target.value)}
          className="mt-1 block w-full resize-y rounded-sm border border-rule bg-paper p-3 text-sm leading-relaxed" />
      </div>
      <div className="text-sm">
        <button type="button" onClick={() => void suggestText()} disabled={!ai || busy}
          className="min-h-11 text-action underline underline-offset-4 disabled:text-muted disabled:no-underline">Suggest wording online</button>
        {!ai && <p className="text-xs text-muted">Firebase is unconfigured. You can still edit and download the letter.</p>}
        {ai && policyClauses.length > 0 && <p className="text-xs text-muted">Applied coverage terms are included when you request wording online.</p>}
        {draftStatus && <p role="status" className="text-muted">{draftStatus}</p>}
        {draft && prose && <div className="mt-2 space-y-2">
          <InferenceRouteBadge source={draft.inferenceSource} />
          <p className="whitespace-pre-wrap text-muted">{prose}</p>
          <button type="button" className="min-h-11 text-action hover:underline" onClick={() => setEditedMessage(prose)}>Use this wording</button>
        </div>}
      </div>
      {!isComplaint && (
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
        {!isComplaint && <a
          href={!isExample && emailIsValid && message.trim() ? mailto : undefined}
          role="link"
          aria-disabled={isExample || !emailIsValid || !message.trim()}
          className={`inline-flex min-h-11 items-center gap-2 rounded-sm px-4 text-sm font-semibold ${!isExample && emailIsValid && message.trim() ? "bg-action text-paper hover:bg-action-hover" : "bg-sheet text-muted"}`}>
          <Mail className="size-4" aria-hidden="true" /> Open email draft
        </a>}
        <button type="button" onClick={() => triggerFileDownload(`${safeFilename}.pdf`, buildPacketPdfBytes(kind, claim, report, letterMessage, evidenceLineIds), "application/pdf")}
          className={`inline-flex min-h-11 items-center gap-2 rounded-sm border border-rule px-4 text-sm font-semibold hover:bg-sheet`}>
          <Download className="size-4" aria-hidden="true" /> {isComplaint ? "Download complaint PDF" : "Download PDF"}
        </button>
        {isComplaint && <a href="https://content.naic.org/state-insurance-departments" target="_blank" rel="noreferrer"
          className="inline-flex min-h-11 items-center gap-2 rounded-sm bg-action px-4 text-sm font-semibold text-paper hover:bg-action-hover">
          <ArrowUpRight className="size-4" aria-hidden="true" /> Find your state’s filing portal
        </a>}
      </div>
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
