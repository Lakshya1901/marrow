"use client";

export interface LocalPdfExtractionResult {
  extractedText: string;
  pageImagesBase64: Array<{ pageNumber: number; mimeType: "image/png"; dataBase64: string }>;
  pageCount: number;
  isScannedFallback: boolean;
  exceededBudget: boolean;
  omittedPages: number;
}

const MAX_LOCAL_EXTRACTED_CHARS = 18_000; // Conservative ~4,500-6,000 token budget guard per REQ-05.1/05.5
const MAX_LOCAL_RENDERED_PAGES = 3;

/**
 * REQ-05.2: Extract text or render page images strictly inside the browser
 * so raw PDF bytes never leave the user's device.
 */
export async function extractPdfLocallyInBrowser(file: File): Promise<LocalPdfExtractionResult> {
  const buffer = await file.arrayBuffer();
  const pdfjs = await import("pdfjs-dist");

  if (typeof window !== "undefined" && !pdfjs.GlobalWorkerOptions.workerSrc) {
    pdfjs.GlobalWorkerOptions.workerSrc = new URL(
      "pdfjs-dist/build/pdf.worker.min.mjs",
      import.meta.url,
    ).toString();
  }

  const loadingTask = pdfjs.getDocument({ data: new Uint8Array(buffer) });
  const pdf = await loadingTask.promise;
  const pageCount = pdf.numPages;

  const textParts: string[] = [];
  const pagesWithoutText: number[] = [];
  let omittedPages = 0;

  for (let p = 1; p <= pageCount; p++) {
    const page = await pdf.getPage(p);
    const content = await page.getTextContent();
    const pageText = content.items
      .map((item) => ("str" in item ? item.str + (item.hasEOL ? "\n" : " ") : ""))
      .join("")
      .replace(/[^\S\n]+/g, " ")
      .trim();

    if (!pageText) {
      pagesWithoutText.push(p);
    } else {
      const candidate = `[Page ${p}]\n${pageText}\n`;
      if (textParts.join("\n").length + candidate.length > MAX_LOCAL_EXTRACTED_CHARS) {
        omittedPages += pageCount - p + 1;
        break;
      }
      textParts.push(candidate);
    }
  }

  const combinedText = textParts.join("\n").trim();

  // A scanned PDF can contain only headers as selectable text. Render those pages as images too.
  const isScannedFallback = combinedText.length < 60;
  const pagesToRender = isScannedFallback
    ? Array.from({ length: Math.min(pageCount, MAX_LOCAL_RENDERED_PAGES) }, (_, index) => index + 1)
    : pagesWithoutText.slice(0, MAX_LOCAL_RENDERED_PAGES);
  const pageImagesBase64: LocalPdfExtractionResult["pageImagesBase64"] = [];

  for (const p of pagesToRender) {
    const page = await pdf.getPage(p);
    const viewport = page.getViewport({ scale: 1.5 });
    const canvas = document.createElement("canvas");
    canvas.width = Math.ceil(viewport.width);
    canvas.height = Math.ceil(viewport.height);
    const context = canvas.getContext("2d");
    if (!context) continue;

    await page.render({ canvasContext: context, viewport, canvas }).promise;
    const dataUrl = canvas.toDataURL("image/png");
    const base64 = dataUrl.split(",")[1] ?? "";
    if (base64) {
      pageImagesBase64.push({
        pageNumber: p,
        mimeType: "image/png",
        dataBase64: base64,
      });
    }
  }

  const unreadPages = isScannedFallback
    ? pageCount - pageImagesBase64.length
    : omittedPages + pagesWithoutText.length - pageImagesBase64.length;
  await pdf.destroy();

  return {
    extractedText: combinedText,
    pageImagesBase64,
    pageCount,
    isScannedFallback,
    exceededBudget: unreadPages > 0,
    omittedPages: unreadPages,
  };
}
