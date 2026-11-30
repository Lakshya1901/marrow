// Renders docs/diagrams/*.mmd to themed, self-contained SVGs in public/diagrams/.
// Run with `npm run diagrams`. The SVGs are committed, so the site build needs no browser.
import { readdir, readFile, writeFile, mkdir } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const sourceDir = path.join(root, "docs", "diagrams");
const outputDir = path.join(root, "public", "diagrams");
const bundle = path.join(root, "node_modules", "mermaid", "dist", "mermaid.min.js");
const fontFamily = "Inter, system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif";

const themes = {
  light: { background: "#f7f3ea", text: "#30271e", node: "#eee6d6", accent: "#633d37", line: "#655747", rule: "#cbbca8" },
  dark: { background: "#1f1a15", text: "#f2ebe0", node: "#2d261f", accent: "#c9a27e", line: "#c9a27e", rule: "#5b4d3e" },
};

function themeVariables(t) {
  return {
    fontFamily, fontSize: "15px", background: t.background, mainBkg: t.node, primaryColor: t.node, primaryTextColor: t.text,
    primaryBorderColor: t.accent, secondaryColor: t.node, tertiaryColor: t.background, lineColor: t.line, textColor: t.text,
    nodeBorder: t.accent, clusterBkg: t.background, clusterBorder: t.rule, titleColor: t.text, edgeLabelBackground: t.background,
    actorBkg: t.node, actorBorder: t.accent, actorTextColor: t.text, actorLineColor: t.rule, signalColor: t.line, signalTextColor: t.text,
    labelBoxBkgColor: t.node, labelBoxBorderColor: t.accent, labelTextColor: t.text, loopTextColor: t.text,
    noteBkgColor: t.node, noteBorderColor: t.accent, noteTextColor: t.text, activationBkgColor: t.node, activationBorderColor: t.accent,
    sequenceNumberColor: t.background,
  };
}

/** Gives the SVG an intrinsic size and background so it renders correctly as an <img>. */
function finish(svg, t) {
  const viewBox = svg.match(/viewBox="([\d.\s-]+)"/)?.[1].split(/\s+/).map(Number);
  if (!viewBox || viewBox.length !== 4) throw new Error("Mermaid returned an SVG without a viewBox.");
  const [, , width, height] = viewBox;
  return svg
    .replace(/<svg\b([^>]*)>/, (_, attributes) => {
      const kept = attributes
        .replace(/\s(width|height)="[^"]*"/g, "")
        .replace(/\sstyle="[^"]*"/, "");
      return `<svg${kept} width="${Math.ceil(width)}" height="${Math.ceil(height)}" style="background-color:${t.background};font-family:${fontFamily}">`;
    })
    .replace(/<br>/g, "<br/>");
}

const names = (await readdir(sourceDir)).filter((file) => file.endsWith(".mmd")).sort();
await mkdir(outputDir, { recursive: true });
const browser = await chromium.launch();
try {
  const page = await browser.newPage();
  await page.setContent("<!doctype html><html><body></body></html>");
  await page.addScriptTag({ path: bundle });
  for (const file of names) {
    const name = path.basename(file, ".mmd");
    const source = await readFile(path.join(sourceDir, file), "utf8");
    for (const [mode, t] of Object.entries(themes)) {
      const svg = await page.evaluate(async ({ source, vars, css, id, fontFamily }) => {
        mermaid.initialize({
          startOnLoad: false, htmlLabels: false, theme: "base", themeVariables: vars, themeCSS: css, securityLevel: "strict", fontFamily,
          flowchart: { htmlLabels: false, curve: "basis", nodeSpacing: 36, rankSpacing: 46, padding: 12, subGraphTitleMargin: { top: 10, bottom: 14 } },
          sequence: { useMaxWidth: false, mirrorActors: false, wrap: true, width: 130, messageMargin: 34 },
        });
        return (await mermaid.render(id, source)).svg;
      }, { source, vars: themeVariables(t), css: `.edgeLabel rect, .labelBkg { fill: ${t.background}; stroke: none; opacity: 1; }`, id: `diagram-${name}-${mode}`, fontFamily });
      await writeFile(path.join(outputDir, `${name}-${mode}.svg`), `${finish(svg, t)}\n`);
      console.log(`public/diagrams/${name}-${mode}.svg`);
    }
  }
} finally {
  await browser.close();
}
