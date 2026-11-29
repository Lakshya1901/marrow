import type { ClaimDocument } from "@/types/marrow";
import { parseJsonToClaimDocument, parseTextBillToClaimDocument } from "./text-json";
import { parseX12ToClaimDocument, serializeClaimDocumentToX12 } from "./x12";

export function detectIsEdiX12(content: string, filename?: string): boolean {
  if (filename && /\.(edi|x12)$/i.test(filename)) return true;
  return content.trimStart().startsWith("ISA");
}

export function parseClaimContent(
  content: string,
  options: { filename?: string; title?: string } = {},
): ClaimDocument {
  const title = options.title ?? options.filename ?? "Uploaded Claim";
  const trimmed = content.trim();

  if (detectIsEdiX12(trimmed, options.filename)) {
    return parseX12ToClaimDocument(trimmed, title);
  }

  if (options.filename?.toLowerCase().endsWith(".json") || trimmed.startsWith("{")) {
    return parseJsonToClaimDocument(trimmed, title);
  }

  return parseTextBillToClaimDocument(trimmed, title);
}

export {
  parseJsonToClaimDocument,
  parseTextBillToClaimDocument,
  parseMoneyStringToMinor,
} from "./text-json";
export {
  parseX12ToClaimDocument,
  serializeClaimDocumentToX12,
  detectX12Delimiters,
  minorToX12Dollars,
} from "./x12";
