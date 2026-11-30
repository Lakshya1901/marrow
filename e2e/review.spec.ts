import { expect, test, type Page } from "@playwright/test";

/** Opens the example, optionally with a stubbed Chrome Prompt API availability. */
async function openExample(page: Page, nano?: "unavailable" | "downloadable") {
  if (nano) await page.addInitScript((availability) => {
    (window as unknown as { LanguageModel: unknown }).LanguageModel = { availability: async () => availability };
  }, nano);
  await page.goto("/");
  await page.getByRole("button", { name: "Try an example" }).click();
  await expect(page.locator("#potential-savings")).toBeVisible();
}

test.describe("review page flow", () => {
  test.beforeEach(async ({ page }) => {
    await openExample(page);
  });

  test("shows the privacy router without any click", async ({ page }) => {
    const router = page.getByRole("region", { name: /closer to your device/i });
    await expect(router).toBeVisible();
    await expect(router.getByText("0 bytes of your bill left this device")).toBeVisible();
    await expect(router.getByText("Sensitivity-tiered routing")).toBeVisible();

    const read = router.locator('[data-route-step="read_bill"]');
    await expect(read).toContainText("Read your bill");
    await expect(read.locator('[data-inference-source="deterministic"]')).toHaveText(/Rules engine on this device/);
    await expect(read).toContainText("0 bytes sent");

    await expect(router.locator('[data-route-step="explain_findings"]')).toContainText("Explain each finding");
    await expect(router.locator('[data-route-step="draft_letter"]')).toContainText("Draft your letter");
  });

  test("puts the router directly under the savings figure", async ({ page }) => {
    const savings = await page.locator("#potential-savings").boundingBox();
    const router = await page.getByRole("region", { name: /closer to your device/i }).boundingBox();
    expect(savings && router && router.y > savings.y).toBe(true);
  });

  test("lays the review out in three steps", async ({ page }) => {
    for (const title of ["Findings", "Understand", "Act"]) {
      await expect(page.getByRole("heading", { level: 2, name: title, exact: true })).toBeVisible();
    }
    const steps = page.getByRole("navigation", { name: "Review steps" });
    await expect(steps.getByRole("link")).toHaveText(["1Findings", "2Understand", "3Act"]);
  });

  test("keeps the hooks other tests rely on", async ({ page }) => {
    await expect(page.getByText(/View all charges \(\d+\)/)).toBeVisible();
    await expect(page.getByText("Insurance policy clause (optional)")).toBeVisible();
    await expect(page.getByRole("link", { name: "Start resolving this bill" })).toHaveAttribute("href", "#step-act");
  });
});

test.describe("step 2 by Gemini Nano state", () => {
  test("explains how to enable Gemini Nano when it is unavailable and cloud help is off", async ({ page }) => {
    await openExample(page, "unavailable");
    const understand = page.locator("#step-understand");
    await expect(understand).toContainText("chrome://flags/#prompt-api-for-gemini-nano");
    await expect(understand).toContainText("chrome://flags/#optimization-guide-on-device-model");
    await expect(understand.getByRole("list", { name: "Flagged charges" })).toBeVisible();
  });

  test("offers the one-time model download when Gemini Nano is downloadable", async ({ page }) => {
    await openExample(page, "downloadable");
    await expect(page.locator("#step-understand").getByRole("button", { name: "Download the private model (one time)" })).toBeVisible();
  });
});
