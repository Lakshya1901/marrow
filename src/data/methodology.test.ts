import { describe, expect, it } from "vitest";
import { judgingMap, methodologyColumns, methodologyMarkdownTable, methodologyRows } from "./methodology";

describe("methodologyMarkdownTable", () => {
  const lines = methodologyMarkdownTable().split("\n");
  const columnCount = (line: string) => line.split(/(?<!\\)\|/).length - 2;

  it("has a header, a divider and one line per row", () => {
    expect(methodologyRows).toHaveLength(9);
    expect(lines).toHaveLength(methodologyRows.length + 2);
  });

  it("has five columns on every line", () => {
    expect(methodologyColumns).toHaveLength(5);
    for (const line of lines) expect(columnCount(line)).toBe(5);
  });

  it("links every row to the live site or the source on GitHub", () => {
    for (const line of lines.slice(2)) expect(line).toMatch(/\]\(https:\/\/(?:usemarrow\.web\.app|github\.com\/Lakshya1901\/marrow\/blob\/main)\//);
  });
});

describe("judgingMap", () => {
  it("covers the four judging criteria", () => {
    expect(judgingMap.map((row) => row.criterion)).toEqual(["Technological Implementation", "Design", "Potential Impact", "Quality of the Idea"]);
  });
});

describe("README", () => {
  it("shows the same master table as the Firebase logic page", async () => {
    const { readFileSync } = await import("node:fs");
    expect(readFileSync("README.md", "utf8")).toContain(methodologyMarkdownTable());
  });
});
