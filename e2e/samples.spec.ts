import path from "node:path";
import { expect, test, type Page } from "@playwright/test";
import manifest from "../public/samples/manifest.json";
import samplePolicies from "../src/data/sample-policies.json";

import { formatBillAmount as usd } from "../src/lib/bill-totals";

async function upload(page: Page, publicPath: string) {
  await page.goto("/");
  await page.getByLabel("Medical bill file").setInputFiles(path.join("public", publicPath));
}

for (const sample of manifest) {
  for (const file of sample.files.filter((item) => item.kind !== "eob")) {
    test(`${sample.id}: ${path.basename(file.path)} gives the expected review`, async ({ page }) => {
      const scanned = file.kind === "photo";
      if (scanned) test.setTimeout(240_000);
      await upload(page, file.path);
      const savings = page.locator("#potential-savings");
      await expect(savings).toBeVisible({ timeout: scanned ? 200_000 : 30_000 });
      await expect(page.getByText(`View all charges (${sample.expected.lineCount})`)).toBeVisible();
      if (sample.expected.potentialSavingsMinor != null) {
        await expect(savings).toHaveText(usd(sample.expected.potentialSavingsMinor, sample.expected.currency));
      }
      if (sample.coverageClauseId && sample.expectedWithCoverage?.potentialSavingsMinor != null) {
        const policy = samplePolicies.find((item) => item.id === sample.coverageClauseId)!;
        await page.getByText("Insurance policy clause (optional)").click();
        await page.getByLabel(policy.title).check();
        await page.getByRole("button", { name: "Apply coverage terms" }).click();
        await expect(savings).toHaveText(usd(sample.expectedWithCoverage.potentialSavingsMinor, sample.expected.currency));
      }
    });
  }
  for (const file of sample.files.filter((item) => item.kind === "eob")) {
    test(`${sample.id}: ${path.basename(file.path)} opens as an insurer statement`, async ({ page }) => {
      await upload(page, file.path);
      await expect(page.locator("#potential-savings")).toBeVisible();
    });
  }
}

test("Open in Marrow loads a sample through the upload path", async ({ page }) => {
  await page.goto("/samples");
  await page.locator("#duplicate-mri").getByRole("link", { name: "Open in Marrow" }).click();
  await expect(page.locator("#potential-savings")).toHaveText("$820.00");
});

test("the in-app example matches the downloadable statement", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Try an example" }).click();
  await expect(page.locator("#potential-savings")).toHaveText("$3,982.00");
});
