import { expect, test } from "@playwright/test";

test("the app shell and the example review work offline", async ({ page, context }) => {
  await page.goto("/");
  await page.evaluate(() => navigator.serviceWorker.ready);
  // The first load may predate the worker taking control; one reload makes the page controlled.
  await page.reload();
  await expect.poll(() => page.evaluate(() => Boolean(navigator.serviceWorker.controller))).toBe(true);

  await context.setOffline(true);
  await page.reload();

  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(page.getByText("You’re offline. Marrow still checks your bill on this device.")).toBeVisible();
  await page.getByRole("button", { name: "Try an example" }).click();
  await expect(page.locator("#potential-savings")).toHaveText("$3,982.00");

  await context.setOffline(false);
  await expect(page.getByText("You’re offline.")).toBeHidden();
});
