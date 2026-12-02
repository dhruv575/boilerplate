import { expect, test } from "@playwright/test";

import { isMobile } from "./helpers";

test("search: focus stays on the same input while typing; URL follows; nothing lost", async ({ page }) => {
  await page.goto("/");
  if (isMobile(page)) await page.getByRole("link", { name: "Search posts and writers" }).tap();
  else await page.getByRole("searchbox", { name: "Search" }).first().click();
  await expect(page).toHaveURL(/\/search/);

  const word = "lentil soup";
  let probe: string | null = null;
  for (let i = 0; i < word.length; i++) {
    await page.keyboard.type(word[i]);
    await page.waitForTimeout(i % 4 === 3 ? 260 : 60); // let some debounced ?q= writes land mid-word
    const state = await page.evaluate(() => {
      const el = document.activeElement as HTMLInputElement;
      el.dataset.probe ??= String(Math.random());
      return { probe: el.dataset.probe, label: el.getAttribute("aria-label") };
    });
    expect(state.label).toBe("Search");
    if (i === 1) probe = state.probe;
    if (i > 1) expect(state.probe, "the focused input was replaced").toBe(probe);
  }
  await expect(page).toHaveURL(/\?q=lentil(\+|%20)soup$/);
  expect(await page.evaluate(() => (document.activeElement as HTMLInputElement).value)).toBe(word);
});

test("search: empty state shows suggestions; typing shows highlighted live results", async ({ page }) => {
  await page.goto("/search");
  await expect(page.getByRole("heading", { name: "Writers to follow" })).toBeVisible();
  await page.keyboard.type("the");
  await expect(page.locator("mark").first()).toBeVisible();
});
