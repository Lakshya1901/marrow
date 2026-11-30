// Renders the social preview image and app icons into public/ with Playwright.
// Run with: node scripts/render-og.mjs
import { readFile, writeFile } from "node:fs/promises";

const { chromium } = await import("playwright");
const publicDir = new URL("../public/", import.meta.url);
const mark = `data:image/png;base64,${(await readFile(new URL("marrow-mark.png", publicDir))).toString("base64")}`;

const html = `<!doctype html>
<html><head><meta charset="utf-8"><style>
  * { box-sizing: border-box; margin: 0; }
  body { width: 1200px; height: 630px; background: #f7f3ea; color: #30271e; font-family: "Liberation Serif", Georgia, "Times New Roman", serif; position: relative; overflow: hidden; }
  .bar { position: absolute; inset: 0 0 auto 0; height: 14px; background: #633d37; }
  .brand { position: absolute; left: 72px; top: 64px; display: flex; align-items: center; gap: 20px; font-size: 44px; font-weight: 700; }
  .brand img { width: 72px; height: 72px; }
  h1 { position: absolute; left: 72px; top: 190px; width: 620px; font-size: 68px; line-height: 1.08; font-weight: 700; }
  .sub { position: absolute; left: 72px; top: 440px; width: 600px; font-size: 30px; line-height: 1.35; color: #655747; }
  .note { position: absolute; left: 72px; bottom: 52px; font-size: 24px; color: #633d37; }
  .card { position: absolute; right: 72px; top: 190px; width: 380px; background: #eee6d6; border-top: 4px solid #633d37; padding: 32px; }
  .card small { display: block; font-size: 24px; color: #655747; }
  .card strong { display: block; margin-top: 14px; font-size: 30px; color: #30271e; }
  .card em { display: block; margin-top: 6px; font-size: 72px; font-style: normal; font-weight: 700; color: #633d37; }
  .rows { margin-top: 24px; border-top: 1px solid #cbbca8; }
  .rows span { display: block; padding: 12px 0; border-bottom: 1px solid #cbbca8; font-size: 22px; color: #655747; }
</style></head><body>
  <div class="bar"></div>
  <div class="brand"><img src="${mark}" alt="">Marrow</div>
  <h1>Save on medical bills. Keep them private.</h1>
  <p class="sub">Finds duplicate and wrongful charges on your device, then drafts your appeal.</p>
  <p class="note">Built with Firebase AI Logic</p>
  <div class="card">
    <small>Example bill</small>
    <strong>Potential savings</strong>
    <em>$3,982</em>
    <div class="rows"><span>Duplicate charge</span><span>Charge not allowed</span><span>Appeal letter ready</span></div>
  </div>
</body></html>`;

const browser = await chromium.launch();
try {
  const page = await browser.newPage({ viewport: { width: 1200, height: 630 } });
  await page.setContent(html);
  await page.evaluate(() => document.fonts.ready);
  await writeFile(new URL("og.png", publicDir), await page.screenshot({ type: "png" }));

  await page.setContent(`<img id="mark" src="${mark}" alt="">`);
  await page.waitForFunction(() => document.getElementById("mark").complete);
  for (const [name, size] of [["icon-192.png", 192], ["icon-512.png", 512], ["apple-touch-icon.png", 180]]) {
    const base64 = await page.evaluate((side) => {
      const canvas = document.createElement("canvas");
      canvas.width = canvas.height = side;
      const context = canvas.getContext("2d");
      context.fillStyle = "#633d37";
      context.fillRect(0, 0, side, side);
      context.imageSmoothingQuality = "high";
      context.drawImage(document.getElementById("mark"), 0, 0, side, side);
      return canvas.toDataURL("image/png").split(",")[1];
    }, size);
    await writeFile(new URL(name, publicDir), Buffer.from(base64, "base64"));
  }
} finally {
  await browser.close();
}
