import { expect, test } from "@playwright/test";

test.describe("Firebase logic", () => {
  test("shows the master table and the judges table", async ({ page }) => {
    await page.goto("/firebase-logic");
    await expect(page.getByRole("heading", { level: 1, name: "Firebase logic" })).toBeVisible();
    const master = page.getByRole("table", { name: /Nine patient problems/ });
    await expect(master.locator("tbody tr")).toHaveCount(9);
    await expect(master.locator("thead th")).toHaveCount(5);
    const judges = page.getByRole("table", { name: "Where to see each judging criterion" });
    await expect(judges.locator("tbody tr")).toHaveCount(4);
    await expect(page.getByRole("link", { name: /on GitHub/ })).toHaveCount(0);
  });

  test("gives every service its anchor", async ({ page }) => {
    await page.goto("/firebase-logic");
    for (const id of ["ai-logic", "app-check", "remote-config", "firestore", "auth", "performance", "hosting"]) {
      await expect(page.locator(`#service-${id}`)).toBeAttached();
    }
  });

  test("loads every architecture diagram", async ({ page }) => {
    await page.goto("/firebase-logic#diagrams");
    const images = page.locator("#diagrams picture img");
    await expect(images).toHaveCount(4);
    for (let index = 0; index < 4; index += 1) {
      const image = images.nth(index);
      await image.scrollIntoViewIfNeeded();
      await expect.poll(() => image.evaluate((element: HTMLImageElement) => element.naturalWidth)).toBeGreaterThan(0);
      await expect(image).toHaveAttribute("alt", /.{40,}/);
    }
  });

  test("explains why the route lab is off in a keyless build", async ({ page }) => {
    await page.goto("/firebase-logic#route-lab");
    await expect(page.locator("#route-lab")).toContainText("Firebase is not configured in this build");
    await expect(page.locator("#route-lab").getByRole("button")).toHaveCount(0);
  });

  test("keeps the page from scrolling sideways at phone width", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/firebase-logic");
    await expect(page.locator("#diagrams picture img").first()).toBeAttached();
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow).toBeLessThanOrEqual(0);
  });

  test("sends the old how-it-works page to Firebase logic", async ({ page }) => {
    await page.goto("/how-it-works");
    await page.waitForURL("**/firebase-logic");
  });
});
