import { z } from "zod";
import { Schema } from "firebase/ai";

// "may" is only a month when capitalized, so "lines 1 and 3 may match" is left alone.
const MONTHS = "(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)";
const CURRENCY_CODES = "(?:USD|EUR|GBP|CAD|AUD|NZD|CHF|JPY|INR|MXN)";

const dateTexts = [
  /\b\d{4}-\d{1,2}-\d{1,2}\b/g,
  /\b\d{1,2}[/.-]\d{1,2}[/.-]\d{2,4}\b/g,
  new RegExp(`\\b${MONTHS}\\.?\\s+\\d{1,2}(?:st|nd|rd|th)?(?:,?\\s+\\d{4})?\\b`, "gi"),
  new RegExp(`\\b\\d{1,2}(?:st|nd|rd|th)?\\s+${MONTHS}\\.?(?:,?\\s+\\d{4})?\\b`, "gi"),
  /\bMay\s+\d{1,2}(?:st|nd|rd|th)?(?:,?\s+\d{4})?\b/g,
  /\b\d{1,2}(?:st|nd|rd|th)?\s+May(?:,?\s+\d{4})?\b/g,
];
const moneyTexts = [
  new RegExp(`(?:[$€£¥₹]|\\b${CURRENCY_CODES}\\b)\\s?\\d[\\d,]*(?:\\.\\d+)?`, "gi"),
  new RegExp(`\\b\\d[\\d,]*(?:\\.\\d+)?\\s?(?:dollars?|euros?|pounds?|${CURRENCY_CODES})\\b`, "gi"),
  /\b\d{1,3}(?:,\d{3})+(?:\.\d+)?\b/g,
  /\b\d+\.\d+\b/g,
];

/** Removes any amount or date from model text, so AI wording can never introduce a number. */
export function stripAmountsAndDates(text: string): string {
  let result = text;
  for (const pattern of dateTexts) result = result.replace(pattern, "the listed date");
  for (const pattern of moneyTexts) result = result.replace(pattern, "the listed amount");
  return result.replace(/\s{2,}/g, " ").trim();
}

const itemSchema = z.object({
  line: z.number().int().positive(),
  plainEnglish: z.string().trim().min(1).max(700),
  whatToAsk: z.string().trim().min(1).max(500),
});
const responseSchema = z.object({
  summary: z.string().trim().min(1).max(1500),
  items: z.array(z.unknown()).max(60).default([]),
});

export interface ExplanationItem {
  line: number;
  plainEnglish: string;
  whatToAsk: string;
}
export interface ParsedExplanation {
  summary: string;
  items: ExplanationItem[];
}

/**
 * Validates a model reply. Items for lines that were not flagged are dropped, and every
 * text field is stripped of amounts and dates. Throws when the summary is unusable.
 */
export function parseExplanation(value: unknown, flaggedLineNumbers: ReadonlySet<number>): ParsedExplanation {
  const parsed = responseSchema.safeParse(value);
  if (!parsed.success) throw new Error("The explanation was empty or malformed.");
  const summary = stripAmountsAndDates(parsed.data.summary);
  if (!summary) throw new Error("The explanation was empty.");
  const seen = new Set<number>();
  const items: ExplanationItem[] = [];
  for (const raw of parsed.data.items) {
    const item = itemSchema.safeParse(raw);
    if (!item.success || !flaggedLineNumbers.has(item.data.line) || seen.has(item.data.line)) continue;
    const plainEnglish = stripAmountsAndDates(item.data.plainEnglish);
    const whatToAsk = stripAmountsAndDates(item.data.whatToAsk);
    if (!plainEnglish || !whatToAsk) continue;
    seen.add(item.data.line);
    items.push({ line: item.data.line, plainEnglish, whatToAsk });
  }
  return { summary, items };
}

/** Reads the summary text out of a partly streamed JSON reply, so it can show while it arrives. */
export function partialSummary(streamed: string): string {
  const match = streamed.match(/"summary"\s*:\s*"((?:[^"\\]|\\.)*)/);
  if (!match) return "";
  const body = match[1].replace(/\\$/, "");
  try {
    return stripAmountsAndDates(JSON.parse(`"${body}"`) as string);
  } catch {
    return "";
  }
}

export const explanationJsonSchema = {
  type: "object",
  properties: {
    summary: { type: "string" },
    items: {
      type: "array",
      items: {
        type: "object",
        properties: {
          line: { type: "integer" },
          plainEnglish: { type: "string" },
          whatToAsk: { type: "string" },
        },
        required: ["line", "plainEnglish", "whatToAsk"],
      },
    },
  },
  required: ["summary", "items"],
} as const;

export function explanationCloudSchema() {
  return Schema.object({
    properties: {
      summary: Schema.string(),
      items: Schema.array({
        items: Schema.object({
          properties: {
            line: Schema.integer(),
            plainEnglish: Schema.string(),
            whatToAsk: Schema.string(),
          },
        }),
      }),
    },
  });
}
