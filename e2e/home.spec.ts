import { expect, test } from "@playwright/test";
import { isMobile } from "./helpers";

test("signed-out home: lead story first, then the sign-up pitch (mobile); no hero on desktop", async ({ page }) => {
  await page.goto("/");
  const lead = page.locator("article").first();
  await expect(lead).toBeVisible();
  if (isMobile(page)) {
    await expect(page.getByRole("heading", { level: 1, name: "Stacks" })).toBeVisible();
    const create = page.getByRole("button", { name: "Create free account" }).first();
    const [leadBox, ctaBox] = [await lead.boundingBox(), await create.boundingBox()];
    expect(ctaBox?.y ?? 0).toBeGreaterThan((leadBox?.y ?? 0) + (leadBox?.height ?? 0) - 1);
  } else {
    await expect(page.getByText("Rate what you read, keep a shelf")).toBeHidden();
    // Sign-up stays reachable: header Sign in opens the sheet (with a Create account toggle).
    await page.getByRole("button", { name: "Sign in" }).first().click();
    await expect(page.getByRole("dialog")).toBeVisible();
  }
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});
