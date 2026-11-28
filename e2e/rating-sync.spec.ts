import { expect, test } from "@playwright/test";

import { signUpFresh } from "./helpers";

const avgText = (t: string | null) => (t ?? "").replace(/\s+/g, " ").trim();

test("rating on the Discover lead shows the same average, count and stars on the article page, and back", async ({ page }) => {
  await page.goto("/");
  await signUpFresh(page, "Sync Tester");
  await page.goto("/");
  const lead = page.locator("article").first();
  const leadLink = await lead.locator("a[href^='/a/']").first().getAttribute("href");
  // Open the article once first so its detail is in the cache (the stale-cache case from the bug).
  await page.goto(leadLink ?? "/");
  await page.waitForLoadState("networkidle");
  await page.goBack();

  await lead.getByRole("radiogroup").getByRole("radio").nth(2).click(); // 3 stars
  const leadAvg = avgText(await lead.locator(".num").last().textContent());
  expect(leadAvg).toMatch(/^\d\.\d\s*\|\s*\d+ ratings?$/);
  const [avg, count] = leadAvg.match(/(\d\.\d)\s*\|\s*(\d+)/)?.slice(1) ?? [];

  // Client-side navigation: the cached article detail must already agree.
  await lead.locator("a[href^='/a/']").first().click();
  await expect(page).toHaveURL(/\/a\/\d+/);
  await expect(page.getByRole("button", { name: /Your rating: 3 stars/ }).first()).toBeVisible();
  // The meta line under the title carries the community average: "| ★ 4.0 (2)".
  await expect(page.getByTestId("avg")).toHaveText(new RegExp(`★\\s*${avg.replace(".", "\\.")}\\s*\\(${count}\\)`));

  // And back: change it on the article, Discover agrees.
  await page
    .getByRole("button", { name: /Your rating: 3 stars/ })
    .first()
    .click();
  const sheet = page.getByRole("dialog");
  // Let the sheet finish sliding up (the spring keeps the stars moving for ~0.5s).
  await expect(sheet.getByRole("radio").first()).toBeVisible();
  await page.waitForTimeout(700);
  await sheet.getByRole("radio", { name: /^5 stars/ }).click();
  await expect(page.getByRole("button", { name: /Your rating: 5 stars/ }).first()).toBeAttached();
  if (await sheet.isVisible()) await page.keyboard.press("Escape");
  await page.goBack();
  await expect(page.locator("article").first().getByRole("radiogroup").getByRole("radio", { checked: true })).toHaveAccessibleName(/5/);
});
