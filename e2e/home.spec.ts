import { expect, test } from "@playwright/test";
import { isMobile } from "./helpers";

test("signed-out home: lead story inside the content gutters, no sign-up block under it", async ({ page }) => {
  await page.goto("/");
  const lead = page.locator("article").first();
  await expect(lead).toBeVisible();
  if (isMobile(page)) await expect(page.getByRole("heading", { level: 1, name: "Stxcks" })).toBeVisible();
  await expect(page.getByText("Rate what you read, keep a shelf")).toHaveCount(0);
  // The lead cover stays inside the shell (same gutters as everything else), never edge to edge.
  const cover = await lead.locator("img, [data-cover]").first().boundingBox();
  const width = page.viewportSize()?.width ?? 0;
  expect(cover?.x ?? 0).toBeGreaterThanOrEqual(16);
  expect((cover?.x ?? 0) + (cover?.width ?? 0)).toBeLessThanOrEqual(width - 16);
  // Sign-up stays reachable from the header / Me tab sign-in sheet.
  if (!isMobile(page)) {
    await page.getByRole("button", { name: "Sign in" }).first().click();
    await expect(page.getByRole("dialog")).toBeVisible();
  }
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});
