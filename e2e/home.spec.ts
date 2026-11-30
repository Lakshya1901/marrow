import { expect, test } from "@playwright/test";

test("the home page explains the product", async ({ page }) => {
  await page.goto("/");
  for (const name of ["How it works", "The privacy router", "See a real review", "Built with Firebase", "Sample bills", "Who it’s for"]) {
    await expect(page.getByRole("heading", { level: 2, name })).toBeVisible();
  }
  await expect(page.getByRole("heading", { level: 3, name: "Upload or photograph your bill" })).toBeVisible();
  await expect(page.getByText("The more personal the data, the closer to your device it stays.")).toBeVisible();
  await expect(page.getByRole("link", { name: "Try a realistic sample." })).toHaveAttribute("href", "/samples");
});

test("the Built with Firebase chips link to their sections", async ({ page }) => {
  await page.goto("/");
  const anchors: Record<string, string> = {
    "AI Logic": "ai-logic", "App Check": "app-check", "Remote Config": "remote-config", "Firestore": "firestore",
    "Authentication": "auth", "Performance Monitoring": "performance", "Hosting": "hosting",
  };
  for (const [name, anchor] of Object.entries(anchors)) {
    await expect(page.getByRole("link", { name, exact: true })).toHaveAttribute("href", `/firebase-logic#service-${anchor}`);
  }
});

test("the example review button opens the example", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Open this example" }).click();
  await expect(page.locator("#potential-savings")).toHaveText("$3,982.00");
});

test("the home page does not scroll sideways on a phone", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 2, name: "Who it’s for" })).toBeVisible();
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(0);
});

test("share and install assets are served", async ({ request }) => {
  const og = await request.get("/og.png");
  expect(og.ok()).toBe(true);
  expect(og.headers()["content-type"]).toContain("image/png");
  const manifest = await request.get("/manifest.webmanifest");
  expect(manifest.ok()).toBe(true);
  expect(await manifest.json()).toMatchObject({ name: "Marrow", display: "standalone", start_url: "/" });
  for (const icon of ["/icon-192.png", "/icon-512.png", "/apple-touch-icon.png", "/sw.js"]) {
    expect((await request.get(icon)).ok()).toBe(true);
  }
});

test("the page declares share metadata", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator('meta[property="og:image"]')).toHaveAttribute("content", "https://usemarrow.web.app/og.png");
  await expect(page.locator('meta[name="twitter:card"]')).toHaveAttribute("content", "summary_large_image");
  await expect(page.locator('link[rel="manifest"]')).toHaveAttribute("href", "/manifest.webmanifest");
});
