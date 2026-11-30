import { describe, expect, it } from "vitest";
import { parseExplanation, partialSummary, stripAmountsAndDates } from "../explanations";

const flagged = new Set([1, 3]);

describe("stripAmountsAndDates", () => {
  it.each([
    ["The charge of $1,234.50 looks high.", /\$|1,234|50/],
    ["You were billed 490.00 twice.", /490/],
    ["It cost USD 820 in total.", /820/],
    ["About 75 dollars more.", /75/],
    ["Care on 2026-06-18 was billed again.", /2026|06-18/],
    ["Seen on 06/18/2026 and again.", /06\/18/],
    ["Seen on June 18, 2026 only.", /June|18|2026/],
    ["Seen on 18 June 2026 only.", /June|18|2026/],
    ["Total of 12,000 for the stay.", /12,000/],
  ])("removes numbers from %s", (text, forbidden) => {
    const cleaned = stripAmountsAndDates(text);
    expect(cleaned).not.toMatch(forbidden);
    expect(cleaned.length).toBeGreaterThan(5);
  });

  it("keeps line numbers and plain words", () => {
    expect(stripAmountsAndDates("Lines 1 and 3 may be the same scan.")).toBe("Lines 1 and 3 may be the same scan.");
  });
});

describe("parseExplanation", () => {
  it("keeps items for flagged lines and drops the rest", () => {
    const result = parseExplanation({
      summary: "Two charges look repeated.",
      items: [
        { line: 1, plainEnglish: "This scan appears twice.", whatToAsk: "Was it done twice?" },
        { line: 2, plainEnglish: "Not flagged.", whatToAsk: "Why?" },
        { line: 3, plainEnglish: "Same scan again.", whatToAsk: "Can you remove it?" },
        { line: 3, plainEnglish: "Duplicate entry.", whatToAsk: "Ignored." },
      ],
    }, flagged);
    expect(result.items.map((item) => item.line)).toEqual([1, 3]);
    expect(result.items[1].plainEnglish).toBe("Same scan again.");
  });

  it("drops malformed items without failing the explanation", () => {
    const result = parseExplanation({
      summary: "Ask about the repeat.",
      items: [{ line: "1", plainEnglish: "x", whatToAsk: "y" }, { line: 1 }, null, { line: 1.5, plainEnglish: "x", whatToAsk: "y" }],
    }, flagged);
    expect(result.items).toEqual([]);
  });

  it("strips amounts and dates from every text field", () => {
    const result = parseExplanation({
      summary: "You may owe $490.00 less.",
      items: [{ line: 1, plainEnglish: "Billed 820.00 on 2026-06-18.", whatToAsk: "Why $820 on June 18?" }],
    }, flagged);
    expect(JSON.stringify(result)).not.toMatch(/\$|490|820|2026|June/);
  });

  it("requires a summary but not items", () => {
    expect(() => parseExplanation({ summary: "  ", items: [] }, flagged)).toThrow();
    expect(() => parseExplanation({ items: [] }, flagged)).toThrow();
    expect(parseExplanation({ summary: "Fine." }, flagged).items).toEqual([]);
  });
});

describe("partialSummary", () => {
  it("reads the summary while the JSON is still arriving", () => {
    expect(partialSummary('{"summary":"Two char')).toBe("Two char");
    expect(partialSummary('{"summary":"Done.","items":[{"li')).toBe("Done.");
    expect(partialSummary('{"summ')).toBe("");
  });

  it("handles escapes and half-written escapes", () => {
    expect(partialSummary('{"summary":"He said \\"hi\\" and')).toBe('He said "hi" and');
    expect(partialSummary('{"summary":"ends with a slash\\')).toBe("ends with a slash");
  });

  it("never shows a number that the final text would strip", () => {
    expect(partialSummary('{"summary":"You owe $490.00 today')).not.toMatch(/490/);
  });
});
