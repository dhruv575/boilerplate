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
  expect(leadAvg).toMatch(/\d\.\d\s*· \d+ ratings?/);

  // Client-side navigation: the cached article detail must already agree.
  await lead.locator("a[href^='/a/']").first().click();
  await expect(page).toHaveURL(/\/a\/\d+/);
  const rating = page.getByRole("radiogroup", { name: "Your rating" }).first();
  await expect(rating.getByRole("radio", { checked: true })).toHaveAccessibleName(/3/);
  const [avg, count] = leadAvg.match(/(\d\.\d)\s*· (\d+)/)?.slice(1) ?? [];
  // The star row holds the stars and the community average side by side.
  await expect(rating.locator("xpath=..")).toContainText(new RegExp(`${avg.replace(".", "\\.")}\\s*·\\s*${count} ratings?`));

  // And back: change it on the article, Discover agrees.
  await rating.getByRole("radio").nth(4).click(); // 5 stars
  if (await page.getByRole("dialog").isVisible()) await page.keyboard.press("Escape");
  await page.goBack();
  await expect(page.locator("article").first().getByRole("radiogroup").getByRole("radio", { checked: true })).toHaveAccessibleName(/5/);
});
