/** Minimal shape of a pdf.js document, shared by the browser reader and the tests. */
interface PdfTextItem { str?: string; hasEOL?: boolean }
export interface PdfTextSource {
  numPages: number;
  getPage(pageNumber: number): Promise<{ getTextContent(): Promise<{ items: unknown[] }> }>;
}

export const MAX_LOCAL_EXTRACTED_CHARS = 18_000; // Conservative ~4,500-6,000 token budget guard per REQ-05.1/05.5

/** Reads selectable text page by page, the same way in the browser and in tests. */
export async function readPdfText(pdf: PdfTextSource, maxChars = MAX_LOCAL_EXTRACTED_CHARS) {
  const textParts: string[] = [];
  const pagesWithoutText: number[] = [];
  let omittedPages = 0;
  for (let p = 1; p <= pdf.numPages; p++) {
    const page = await pdf.getPage(p);
    const content = await page.getTextContent();
    const pageText = (content.items as PdfTextItem[])
      .map((item) => ("str" in item ? `${item.str}${item.hasEOL ? "\n" : " "}` : ""))
      .join("")
      .replace(/[^\S\n]+/g, " ")
      .trim();
    if (!pageText) {
      pagesWithoutText.push(p);
      continue;
    }
    const candidate = `[Page ${p}]\n${pageText}\n`;
    if (textParts.join("\n").length + candidate.length > maxChars) {
      omittedPages += pdf.numPages - p + 1;
      break;
    }
    textParts.push(candidate);
  }
  return { text: textParts.join("\n").trim(), pagesWithoutText, omittedPages };
}
