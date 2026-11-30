"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { measure, startTiming } from "@/lib/firebase/perf";

import { Cloud, ChevronDown, FileUp, ListChecks, ShieldCheck, Smartphone, type LucideIcon } from "lucide-react";
import { buildCombinedExample, SYNTHETIC_SAMPLE_CASES } from "@/data/fixtures/sample-cases";
import { SITE } from "@/lib/site";
import { AUDIT_DISCLAIMER, runDeterministicAudit } from "@/lib/audit/engine";
import {
  checkOnDeviceNanoAvailability,
  prepareOnDeviceGeminiNano,
  runFeatureAOnDeviceExtraction,
  type NanoAvailabilityState,
} from "@/lib/ai/hybrid-router";
import { initializeMarrowFirebase, type FirebaseClientStatus } from "@/lib/firebase/client";
import { parseClaimContent, parseTextBillToClaimDocument } from "@/lib/parsers";
import { recognizeBillImages } from "@/lib/parsers/ocr-client";
import { parsePdfBillSections, type PdfBillSection } from "@/lib/parsers/pdf-tables";
import { parseStatementText } from "@/lib/parsers/statement";
import { extractPdfLocallyInBrowser } from "@/lib/parsers/pdf-client";
import { findCountryByCodeOrAlias } from "@/lib/pricing/countries";
import { getBundledSchedulesForCountry } from "@/lib/pricing/schedule-registry";
import type { ClaimDocument, InferenceRouteSource, PricingScheduleSnapshot } from "@/types/marrow";
import { SavedBillCheckIns } from "./ReviewVault";
import { BillReview } from "./BillReview";
import { CountryPicker } from "./CountryPicker";
import { OfflineBanner } from "./OfflineBanner";
import { SiteHeader } from "./SiteHeader";

const STEPS: { icon: LucideIcon; title: string; text: string }[] = [
  { icon: FileUp, title: "Upload or photograph your bill", text: "Add a PDF or a clear photo. It is read on this device." },
  { icon: ShieldCheck, title: "Checked on your device", text: "Marrow looks for duplicate, unbundled and unusually priced charges." },
  { icon: ListChecks, title: "Leave with a letter and a plan", text: "Get a plain-language summary, an appeal letter and the next steps." },
];

const ROUTES: { icon: LucideIcon; task: string; where: string; detail: string }[] = [
  { icon: Smartphone, task: "Read the bill", where: "On your device", detail: "Gemini Nano or local text recognition." },
  { icon: Smartphone, task: "Explain the findings", where: "Device first", detail: "The cloud is used only if you agree, with personal details removed." },
  { icon: Cloud, task: "Draft the letter", where: "Cloud", detail: "Personal details are removed before anything is sent." },
];

const FIREBASE_SERVICES = [
  ["AI Logic", "ai-logic"], ["App Check", "app-check"], ["Remote Config", "remote-config"], ["Firestore", "firestore"],
  ["Authentication", "auth"], ["Performance Monitoring", "performance"], ["Hosting", "hosting"],
] as const;

type PendingReading = {
  input: Parameters<typeof runFeatureAOnDeviceExtraction>[1];
  omittedPages: number;
};

export function ForensicDashboard() {
  const [firebase, setFirebase] = useState<FirebaseClientStatus | null>(null);
  const [nano, setNano] = useState<{ state: NanoAvailabilityState; percent: number; busy: boolean }>({ state: "checking", percent: 0, busy: false });
  const [billSections, setBillSections] = useState<PdfBillSection[]>([]);
  const [claim, setClaim] = useState<ClaimDocument | null>(null);
  const [schedules, setSchedules] = useState<PricingScheduleSnapshot[]>([]);
  const [source, setSource] = useState<InferenceRouteSource | null>(null);
  const [scanText, setScanText] = useState("");
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  const [pending, setPending] = useState<PendingReading | null>(null);
  const [showCountry, setShowCountry] = useState(false);
  const [skipScheme, setSkipScheme] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const countryButton = useRef<HTMLButtonElement>(null);
  const reviewHeading = useRef<HTMLHeadingElement>(null);
  const request = useRef(0);

  const scanRequest = useRef<AbortController | null>(null);
  useEffect(() => {
    let current = true;
    void initializeMarrowFirebase().then((value) => { if (current) setFirebase(value); });
    void measure("marrow_nano_availability", () => checkOnDeviceNanoAvailability()).then((state) => { if (current) setNano({ state, percent: 0, busy: false }); });
    return () => { current = false; scanRequest.current?.abort(); };
  }, []);

  const country = claim?.countryCode ?? null;
  const claimId = claim?.id;
  useEffect(() => {
    if (claimId) reviewHeading.current?.focus();
  }, [claimId]);

  // /?sample=/samples/<file> opens a downloadable sample through the normal upload path.
  useEffect(() => {
    const sample = new URLSearchParams(window.location.search).get("sample");
    if (!sample || !/^\/samples\/[a-z0-9-]+\.(?:pdf|jpg)$/.test(sample)) return;
    let active = true;
    void fetch(sample).then((response) => response.ok ? response.blob() : Promise.reject(new Error("missing"))).then((blob) => {
      if (!active) return;
      const name = sample.split("/").pop()!;
      void ingest(new File([blob], name, { type: blob.type || (name.endsWith(".jpg") ? "image/jpeg" : "application/pdf") }));
    }).catch(() => { if (active) setStatus("That sample couldn’t be loaded. Download it from the samples page instead."); });
    return () => { active = false; };
    // Runs once on load; ingest reads the latest state through refs.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const compatibleSchedules = useMemo(() => schedules.filter((schedule) => schedule.countryCode === country), [country, schedules]);
  const scheme = compatibleSchedules.find((schedule) =>
    schedule.requiresSchemeDetail && schedule.currency === claim?.currency &&
    claim.lineItems.some((line) => schedule.rates.some((rate) =>
      rate.code === line.cptCode && line.serviceDate >= rate.effectiveStart && line.serviceDate <= rate.effectiveEnd)),
  )?.requiresSchemeDetail;
  const region = claim?.facility.regionOrState?.trim().toUpperCase();
  const inferredScheme = country === "CA" && region && region !== "ON" && region !== "ONTARIO"
    ? scheme?.options[1]
    : undefined;
  const selectedScheme = claim?.requiresSchemeDetail?.selectedValue ?? inferredScheme;
  const reviewClaim = useMemo(() => {
    if (!claim || !country || !scheme || !selectedScheme) return claim;
    return { ...claim, requiresSchemeDetail: { ...scheme, countryCode: country, selectedValue: selectedScheme } };
  }, [claim, country, scheme, selectedScheme]);

  const report = useMemo(() => {
    if (!reviewClaim) return null;
    const end = startTiming("marrow_deterministic_audit");
    try {
      return runDeterministicAudit(reviewClaim, {
        schedules: compatibleSchedules,
        multiplierThreshold: firebase?.cmsOverchargeMultiplier,
      });
    } finally {
      end();
    }
  }, [reviewClaim, compatibleSchedules, firebase?.cmsOverchargeMultiplier]);

  function begin() {
    request.current += 1;
   
    scanRequest.current?.abort();
    setScanText("");
    setNano((reader) => ({ ...reader, busy: false }));
    setClaim(null);
    setBillSections([]);
    setSource(null);
    setShowCountry(false);
    setSkipScheme(false);
    setPending(null);
    setStatus("");
    setBusy(false);
    return request.current;
  }

  function openClaim(next: ClaimDocument, nextSource: InferenceRouteSource | null = null) {
    setSchedules(getBundledSchedulesForCountry(next.countryCode ?? ""));
    setClaim({ ...next, customPolicyClauseText: undefined });
    setSource(nextSource);
    setStatus("");
  }

  function openExample(example = buildCombinedExample) {
    begin();
    openClaim(example());
  }

  async function readWithOcr(reading: PendingReading, token: number) {
    const { inlineImages, rawText, filename } = reading.input;
    if (!inlineImages?.length || request.current !== token) return;
    const controller = new AbortController();
    scanRequest.current?.abort();
    scanRequest.current = controller;
    setStatus("Starting local text recognition (non-generative OCR)…");
    try {
      const { texts, unreadPages } = await measure("marrow_local_ocr", () => recognizeBillImages(inlineImages, controller.signal, (page, total, progress) => {
        if (request.current === token) setStatus(`Scanning on this device · page ${page} of ${total} · ${progress}%`);
      }));
      if (request.current !== token) return;
      const text = [rawText, ...texts].filter(Boolean).join("\n");
      const scannedStatement = parseStatementText(text, filename);
      if (scannedStatement) {
        const omittedPages = reading.omittedPages + unreadPages;
        if (omittedPages) scannedStatement.claim.extractionIncomplete = {
          isIncomplete: true,
          reason: "Some pages could not be scanned or some charges were unclear.",
          omittedPagesOrLines: omittedPages + (scannedStatement.claim.extractionIncomplete?.omittedPagesOrLines ?? 0),
        };
        setBillSections([scannedStatement]);
        openClaim({ ...scannedStatement.claim, extractionMethod: "local_ocr", format: /\.pdf$/i.test(filename) ? "pdf" : "image" });
        return;
      }
      const sections = /\.pdf$/i.test(filename) ? parsePdfBillSections(text, filename) : [];
      if (sections.length) {
        const omittedPages = reading.omittedPages + unreadPages;
        for (const { claim } of sections) {
          if (omittedPages) claim.extractionIncomplete = {
            isIncomplete: true,
            reason: "Some pages could not be scanned or some charges were unclear.",
            omittedPagesOrLines: omittedPages + (claim.extractionIncomplete?.omittedPagesOrLines ?? 0),
          };
        }
        setBillSections(sections);
        openClaim({ ...sections[0].claim, extractionMethod: "local_ocr" });
        return;
      }
      const service = firebase ?? await initializeMarrowFirebase();
      let extracted = null;
      if (text && service.ai && await measure("marrow_nano_availability", () => checkOnDeviceNanoAvailability()) === "available") {
        if (request.current !== token) return;
        setStatus("Reading the scanned text on this device…");
        const result = await measure("marrow_feature_a_on_device", () => runFeatureAOnDeviceExtraction(service.ai, { filename, rawText: text })).catch(() => null);
        if (result?.ok && result.claim?.lineItems.length) extracted = result;
      }
      if (request.current !== token) return;
      const claimFromScan = extracted?.claim ?? parseTextBillToClaimDocument(text, filename, { fromScan: true });
      if (!claimFromScan.lineItems.length) {
        setScanText(text);
        setStatus(text ? "The scanner read some text but found no clear itemized charges. Review the text below or try a clearer copy."
          : "The scanner couldn’t read this image. Try a sharper photo with the full bill in frame.");
        return;
      }

      const omittedPages = reading.omittedPages + unreadPages;
      if (omittedPages) claimFromScan.extractionIncomplete = {
        isIncomplete: true,
        reason: "Some pages could not be scanned or some charges were unclear.",
        omittedPagesOrLines: omittedPages + (claimFromScan.extractionIncomplete?.omittedPagesOrLines ?? 0),
      };
      openClaim({ ...claimFromScan, extractionMethod: "local_ocr", format: /\.pdf$/i.test(filename) ? "pdf" : "image" }, extracted?.inferenceSource ?? null);
    } catch {
      if (request.current === token && !controller.signal.aborted) {
        setStatus("The private scanner couldn’t start. Reload Marrow or try a PDF with selectable text.");
      }
    }
  }

  async function readPrivately(reading: PendingReading, token: number) {
    const service = firebase ?? await initializeMarrowFirebase();
    const availability = await measure("marrow_nano_availability", () => checkOnDeviceNanoAvailability());
    if (request.current !== token) return;
    setNano({ state: availability, percent: 0, busy: false });
    if (reading.input.inlineImages?.length && (!service.ai || availability !== "available" || reading.input.rawText || await checkOnDeviceNanoAvailability(true) !== "available")) {
      await readWithOcr(reading, token);
      return;
    }
    if (service.ai && (availability === "downloadable" || availability === "downloading")) {
      setPending(reading);
      setStatus("This bill needs a one-time download so Chrome can read it privately.");
      return;
    }
    if (!service.ai || availability !== "available") {
      setStatus("We couldn’t find itemized charges in this text. Try a clearer scan or a bill that lists each charge.");
      return;
    }
    const result = await measure("marrow_feature_a_on_device", () => runFeatureAOnDeviceExtraction(service.ai, reading.input)).catch(() => null);
    if (request.current !== token) return;
    if (!result?.ok || !result.claim?.lineItems.length) {
      if (reading.input.inlineImages?.length) {
        await readWithOcr(reading, token);
        return;
      }
      setStatus("We couldn’t read the charges. Try a clearer photo or an itemized PDF.");
      return;
    }
    if (reading.omittedPages) {
      result.claim.extractionIncomplete = {
        isIncomplete: true,
        reason: "Some pages could not be read.",
        omittedPagesOrLines: reading.omittedPages + (result.claim.extractionIncomplete?.omittedPagesOrLines ?? 0),
      };
    }
    openClaim(result.claim, result.inferenceSource);
  }

  async function enableReading(reading?: PendingReading) {
    const token = ++request.current;
    setNano((reader) => ({ ...reader, busy: true }));
    if (reading) {
      setBusy(true);
      setPending(null);
      setStatus("Preparing private reading…");
    }
    try {
      const ready = await prepareOnDeviceGeminiNano((percent, state) => {
        if (request.current !== token) return;
        setNano({ state, percent, busy: true });
        if (reading && state === "downloading") setStatus(`Downloading the private reader… ${percent}%`);
      });
      if (request.current !== token) return;
      setNano((reader) => ({ ...reader, state: ready.state, busy: false }));
      if (reading && ready.state === "available") {
        setStatus("Reading your bill on this device…");
        await readPrivately(reading, token);
      } else if (reading) {
        setStatus("The private reader didn’t start. Try a PDF with selectable text or open the example.");
      }
    } catch {
      if (request.current === token) {
        if (reading) setStatus("The private reader didn’t start. Try a PDF with selectable text.");
        setNano((reader) => ({ ...reader, busy: false }));
      }
    } finally {
      if (request.current === token && reading) setBusy(false);
    }
  }

  async function ingest(file: File) {
    const token = begin();
    setStatus("Reading your bill on this device…");
    setBusy(true);
    try {
      const filename = file.name;
      const lower = filename.toLowerCase();
      const reading: PendingReading = { input: { filename }, omittedPages: 0 };
      let parsed: ClaimDocument | undefined;
      let sections: PdfBillSection[] = [];
      if (/\.(json|txt|edi|x12)$/.test(lower)) {
        const content = await file.text();
        parsed = parseClaimContent(content, { filename, title: filename });
        if (lower.endsWith(".txt")) reading.input.rawText = content;
      } else if (lower.endsWith(".pdf") || file.type === "application/pdf") {
        const pdf = await extractPdfLocallyInBrowser(file);
        reading.omittedPages = pdf.omittedPages;
        if (pdf.pageImagesBase64.length) reading.input.inlineImages = pdf.pageImagesBase64;
        if (!pdf.isScannedFallback && pdf.extractedText) {
          reading.input.rawText = pdf.extractedText;
          if (!reading.input.inlineImages) {
            const statement = parseStatementText(pdf.extractedText, filename);
            sections = statement ? [statement] : parsePdfBillSections(pdf.extractedText, filename);
            parsed = sections[0]?.claim ??
              { ...parseTextBillToClaimDocument(pdf.extractedText, filename, { fromScan: true }), format: "pdf" };
          }
        }
      } else if (/\.(png|jpe?g)$/.test(lower) || /image\/(png|jpeg)/.test(file.type)) {
        const dataUrl = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result));
          reader.onerror = () => reject(reader.error);
          reader.readAsDataURL(file);
        });
        reading.input.inlineImages = [{
          mimeType: lower.endsWith(".png") || file.type === "image/png" ? "image/png" : "image/jpeg",
          dataBase64: dataUrl.split(",")[1],
        }];
      } else {
        if (request.current === token) setStatus("Choose a PDF or a JPG or PNG photo of your bill.");
        return;
      }
      if (request.current !== token) return;
      if (parsed?.lineItems.length) {
        if (reading.omittedPages) parsed.extractionIncomplete = {
          isIncomplete: true,
          reason: "Some pages or charges could not be read.",
          omittedPagesOrLines: reading.omittedPages + (parsed.extractionIncomplete?.omittedPagesOrLines ?? 0),
        };
        setBillSections(sections);
        openClaim(parsed);
      } else if (reading.input.rawText || reading.input.inlineImages?.length) {
        await readPrivately(reading, token);
      } else {
        setStatus("We couldn’t find itemized charges. Try an itemized bill from your provider.");
      }
    } catch {
      if (request.current === token) setStatus("We couldn’t open that bill. Try another file or open the example.");
    } finally {
      if (request.current === token) setBusy(false);
    }
  }

  function closeCountryPicker() {
    setShowCountry(false);
    countryButton.current?.focus();
  }

  const countryName = country ? findCountryByCodeOrAlias(country)?.name : null;
  const countryMightHelp = !country && Boolean(claim?.lineItems.some((line) => line.cptCode));

  return (
    <main className="mx-auto flex min-h-screen w-full max-w-4xl flex-col px-5 sm:px-10"
      onDragOver={(event) => { if (event.dataTransfer.types.includes("Files")) event.preventDefault(); }}
      onDrop={(event) => { event.preventDefault(); const file = event.dataTransfer.files[0]; if (file) void ingest(file); }}>
      <SiteHeader current="home" onReset={() => { begin(); window.scrollTo(0, 0); }}>
        {claim && <button type="button" onClick={() => { begin(); window.scrollTo(0, 0); }} className="min-h-11 cursor-pointer underline underline-offset-4">New bill</button>}
      </SiteHeader>
      <OfflineBanner />
      {firebase?.siteNoticeBanner && <p role="status" className="mt-4 border-l-2 border-brand bg-sheet px-4 py-2 text-sm wrap-anywhere">{firebase.siteNoticeBanner}</p>}
      <input ref={fileInput} type="file" className="hidden" aria-label="Medical bill file" accept=".pdf,.png,.jpg,.jpeg,.txt,.json,.edi,.x12"
        onChange={(event) => { const file = event.target.files?.[0]; event.target.value = ""; if (file) void ingest(file); }} />
      {!claim && (
        <section className="flex-1 pb-12 pt-8 sm:pt-14">
          <div className="grid gap-7 border-t-2 border-brand bg-sheet px-6 py-8 md:grid-cols-[minmax(0,1fr)_13rem] md:items-center md:px-9 md:py-12">
            <div>
              <h1 className="marrow-heading text-balance text-[clamp(1.5rem,7.25vw,1.875rem)] leading-[1.06] sm:text-4xl lg:text-5xl">{SITE.headline}</h1>
              <p className="mt-3 font-semibold text-brand">{SITE.tagline}</p>
              <p className="mt-4 max-w-[46ch] text-base leading-relaxed text-muted">{SITE.description}</p>
            </div>
            <div className="flex flex-col gap-1 border-t border-rule pt-5 md:border-l md:border-t-0 md:pl-6 md:pt-0">
              <button type="button" disabled={busy} onClick={() => fileInput.current?.click()} className="min-h-11 w-full rounded-sm bg-brand px-4 font-medium text-paper hover:bg-brand-hover disabled:opacity-60">
                Check my bill
              </button>
              <p className="mt-1 text-center text-xs text-muted">PDF or a clear JPG or PNG</p>
              <button type="button" onClick={() => openExample()} className="min-h-11 w-full text-sm font-medium text-brand underline decoration-rule underline-offset-4 hover:decoration-current">
                Try an example
              </button>
              <details className="border-t border-rule text-sm text-action">
                <summary className="min-h-11 cursor-pointer py-3">More ways to try it</summary>
                <div className="grid gap-2 pb-2 pl-3">
                  <button type="button" onClick={() => openExample(SYNTHETIC_SAMPLE_CASES[2].buildClaim)} className="py-2 text-left text-sm text-brand underline underline-offset-4">Try the MRI comparison</button>
                  <a href="/samples" className="py-2 text-sm text-brand underline underline-offset-4">Download realistic sample bills</a>
                </div>
              </details>
            </div>
          </div>
          <p className="mt-5 max-w-[66ch] text-sm leading-relaxed text-muted">Your original bill stays on this device. You choose whether to request online AI help or share a claim packet.</p>
          {firebase?.app && <SavedBillCheckIns app={firebase.app} />}
          {status && <p role="status" className="mt-5 text-sm text-ink">{status}</p>}
          {scanText && <details className="mt-3 text-sm">
            <summary className="w-fit cursor-pointer py-2 font-medium">View scanned text on this device</summary>
            <pre className="max-h-72 overflow-auto whitespace-pre-wrap wrap-anywhere border border-rule bg-sheet p-3">{scanText}</pre>
          </details>}
          {pending && <button type="button" onClick={() => void enableReading(pending)} className="mt-3 min-h-11 self-start rounded-sm border border-rule px-4 text-action hover:bg-sheet">Prepare private device reader (Gemini Nano)</button>}

          <section className="mt-14 border-t border-rule pt-8" aria-labelledby="how-heading">
            <h2 id="how-heading" className="marrow-heading text-2xl sm:text-3xl">How it works</h2>
            <ol className="mt-6 grid gap-6 sm:grid-cols-3">
              {STEPS.map(({ icon: Icon, title, text }, index) => (
                <li key={title} className="border-t-2 border-brand bg-sheet px-5 py-5">
                  <div className="flex items-center gap-3 text-brand">
                    <Icon className="size-6 shrink-0" aria-hidden="true" />
                    <span className="text-sm font-medium">Step {index + 1}</span>
                  </div>
                  <h3 className="marrow-heading mt-3 text-lg leading-snug">{title}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-muted">{text}</p>
                </li>
              ))}
            </ol>
          </section>

          <section className="mt-14 border-t border-rule pt-8" aria-labelledby="router-heading">
            <h2 id="router-heading" className="marrow-heading text-2xl sm:text-3xl">The privacy router</h2>
            <p className="mt-3 max-w-[60ch] text-base leading-relaxed text-muted">The more personal the data, the closer to your device it stays.</p>
            <ul className="mt-6 border-y border-rule">
              {ROUTES.map(({ icon: Icon, task, where, detail }) => (
                <li key={task} className="grid gap-x-6 gap-y-1 border-b border-rule py-4 last:border-b-0 sm:grid-cols-[11rem_9rem_minmax(0,1fr)] sm:items-center">
                  <span className="font-medium">{task}</span>
                  <span className="inline-flex items-center gap-2 text-sm text-brand"><Icon className="size-4 shrink-0" aria-hidden="true" />{where}</span>
                  <span className="text-sm text-muted">{detail}</span>
                </li>
              ))}
            </ul>
          </section>

          <section className="mt-14 border-t border-rule pt-8" aria-labelledby="review-heading">
            <h2 id="review-heading" className="marrow-heading text-2xl sm:text-3xl">See a real review</h2>
            <p className="mt-3 max-w-[60ch] text-base leading-relaxed text-muted">This is the example bill, checked on this device.</p>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/media/example-review.png" width={1632} height={744} loading="lazy" alt="The example review showing potential savings of $3,982.00 and the charges behind it." className="mt-6 h-auto w-full border border-rule" />
            <button type="button" onClick={() => openExample()} className="mt-4 min-h-11 rounded-sm bg-brand px-4 font-medium text-paper hover:bg-brand-hover">Open this example</button>
          </section>

          <section className="mt-14 border-t border-rule pt-8" aria-labelledby="firebase-heading">
            <h2 id="firebase-heading" className="marrow-heading text-2xl sm:text-3xl">Built with Firebase</h2>
            <ul className="mt-5 flex flex-wrap gap-2">
              {FIREBASE_SERVICES.map(([name, anchor]) => (
                <li key={anchor}>
                  <a href={`/firebase-logic#service-${anchor}`} className="inline-flex min-h-11 items-center rounded-sm border border-rule px-4 text-sm text-action hover:bg-sheet">{name}</a>
                </li>
              ))}
            </ul>
          </section>

          <section className="mt-14 border-t border-rule pt-8" aria-labelledby="samples-heading">
            <h2 id="samples-heading" className="marrow-heading text-2xl sm:text-3xl">Sample bills</h2>
            <p className="mt-3 max-w-[60ch] text-base leading-relaxed text-muted">
              Don’t have a bill handy? <a href="/samples" className="inline-flex min-h-11 items-center text-brand underline underline-offset-4">Try a realistic sample.</a>
            </p>
          </section>

          <section className="mt-14 border-t border-rule pt-8" aria-labelledby="audience-heading">
            <h2 id="audience-heading" className="marrow-heading text-2xl sm:text-3xl">Who it’s for</h2>
            <p className="mt-3 max-w-[60ch] text-base leading-relaxed text-muted">Marrow is for patients in the United States who want to compare a hospital bill with their insurer’s statement before they pay. It points out charges worth questioning and helps you ask for a review.</p>
          </section>
        </section>
      )}
      {reviewClaim && report && (
        <div className="flex-1 py-8 sm:py-12">
          {billSections.length > 1 && <label className="mb-6 flex flex-wrap items-center gap-3 text-sm font-medium">
            Document in this PDF
            <select className="marrow-select" value={reviewClaim.id} onChange={(event) => {
              const selected = billSections.find((section) => section.claim.id === event.target.value);
              if (selected) {
               
                            openClaim(selected.claim);
              }
            }}>
              {billSections.map(({ claim }) => <option key={claim.id} value={claim.id}>{claim.title}</option>)}
            </select>
          </label>}
          <BillReview key={reviewClaim.id}
            uploadedStatement={billSections.find((section) => section.claim.id === reviewClaim.id)?.statement}
            claim={reviewClaim} report={report} firebase={firebase} source={source} headingRef={reviewHeading}
            nano={nano} prepareReader={() => void enableReading()}
            onPolicyChange={(policyClauseIds, customPolicyClauseText) =>
              setClaim((current) => current ? { ...current, policyClauseIds, customPolicyClauseText } : current)} />
          <section className="mt-8 border-t border-rule pt-4" aria-label="Care location">
            <div className="flex flex-wrap items-center gap-x-4 text-sm text-muted">
              {countryName && <span>Care in {countryName}</span>}
              <button ref={countryButton} className="min-h-11 text-action underline decoration-rule underline-offset-4 hover:decoration-current" type="button" aria-expanded={showCountry}
                onClick={() => setShowCountry(!showCountry)}>{countryName ? "Change country" : countryMightHelp ? "Where did you receive care?" : "Choose country"}</button>
            </div>
            {showCountry && <CountryPicker selectedCountryCode={country} onClose={closeCountryPicker} onSelectCountry={(code) => {
                if (code !== country) {
                  request.current += 1;
                 
                                setNano((reader) => ({ ...reader, busy: false }));
                }
                setSchedules(getBundledSchedulesForCountry(code));
                setClaim({ ...reviewClaim, countryCode: code, countryResolution: "manual", countryEvidence: "Chosen by user", requiresSchemeDetail: undefined });
                closeCountryPicker();
                setSkipScheme(false);
              }} />}
            {showCountry && !country && <button className="min-h-11 text-sm text-muted hover:underline" type="button" onClick={closeCountryPicker}>I’m not sure</button>}
            {scheme && country && !skipScheme && !selectedScheme && (
              <div className="mt-3 flex flex-wrap items-center gap-3 text-sm">
                <label htmlFor="pricing-detail">{country === "CA" ? "Was this billed under Ontario’s health plan?" : "Which part of the bill is this?"}</label>
                <span className="relative inline-block max-w-full"><select id="pricing-detail" value="" className="marrow-select max-w-full" onChange={(event) => {
                  const value = event.target.value;
                  if (!value) return;
                  if (value === "skip") setSkipScheme(true);
                  else setClaim({ ...reviewClaim, requiresSchemeDetail: { ...scheme, countryCode: country, selectedValue: value } });
                }}>
                  <option value="">Choose if you know</option>
                  {scheme.options.map((option, index) => <option key={option} value={option}>{country === "CA" ? (index === 0 ? "Yes" : "No") : option}</option>)}
                  <option value="skip">I’m not sure</option>
                </select><ChevronDown className="marrow-select-icon" aria-hidden="true" /></span>
              </div>
            )}
          </section>
        </div>
      )}
      <footer className="flex flex-wrap items-center justify-between gap-x-4 border-t border-rule py-2 text-xs text-muted">
        <span>{AUDIT_DISCLAIMER}</span>
        <a href={SITE.contact} className="inline-flex min-h-11 items-center text-action underline underline-offset-4">Email Marrow</a>
      </footer>
    </main>
  );
}
