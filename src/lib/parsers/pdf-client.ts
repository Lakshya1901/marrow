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

  let textParts: string[] = [];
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
      omittedPages += 1;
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

  // If text extraction succeeded sufficiently, return local text directly
  if (combinedText.length >= 60) {
    return {
      extractedText: combinedText,
      pageImagesBase64: [],
      pageCount,
      isScannedFallback: false,
      exceededBudget: omittedPages > 0,
      omittedPages,
    };
  }

  // Scanned PDF fallback: render first bounded pages to base64 PNG in-browser for Route A ONLY_ON_DEVICE
  const pageImagesBase64: Array<{ pageNumber: number; mimeType: "image/png"; dataBase64: string }> = [];
  const renderCount = Math.min(pageCount, MAX_LOCAL_RENDERED_PAGES);

  for (let p = 1; p <= renderCount; p++) {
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

  return {
    extractedText: combinedText,
    pageImagesBase64,
    pageCount,
    isScannedFallback: true,
    exceededBudget: pageImagesBase64.length < pageCount,
    omittedPages: pageCount - pageImagesBase64.length,
  };
}
