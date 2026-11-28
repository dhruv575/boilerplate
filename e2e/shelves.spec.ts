import { expect, test } from "@playwright/test";

import { signInDemo } from "./helpers";

test("shelves: switching tabs is instant (no request, counts never change or flicker)", async ({ page }) => {
  await page.goto("/");
  await signInDemo(page);
  await page.goto("/me");
  const tabs = page.getByRole("tablist", { name: "Shelf" }).getByRole("tab");
  await expect(tabs.first()).toHaveText(/Saved \d+/);
  await page.waitForLoadState("networkidle");
  const labels = await tabs.allTextContents();

  // Record every API call and every change to the tab labels from here on.
  const calls: string[] = [];
  page.on("request", (r) => {
    const path = new URL(r.url()).pathname;
    // Cover images for rows newly on screen are fine; data requests are not.
    if (path.startsWith("/api/") && !path.startsWith("/api/img/")) calls.push(r.url());
  });
  await page.evaluate(() => {
    const w = window as unknown as { labelLog: string[] };
    w.labelLog = [];
    const list = document.querySelector('[role="tablist"][aria-label="Shelf"]');
    if (list) new MutationObserver(() => w.labelLog.push(list.textContent ?? "")).observe(list, { subtree: true, characterData: true, childList: true });
  });

  for (const name of [/^Read/, /^Shelved/, /^Saved/, /^Read/]) {
    await tabs.filter({ hasText: name }).click();
    await expect(tabs.filter({ hasText: name })).toHaveAttribute("aria-selected", "true");
    await expect(page.locator("main a[href^='/a/']").first().or(page.getByText("Nothing here yet"))).toBeVisible();
  }
  await page.waitForTimeout(300);
  expect(calls, "tab switches must not hit the network").toEqual([]);
  expect(await tabs.allTextContents()).toEqual(labels);
  const log = await page.evaluate(() => (window as unknown as { labelLog: string[] }).labelLog);
  expect(new Set(log.map((t) => t.replace(/\s+/g, ""))).size, "counts flickered").toBeLessThanOrEqual(1);
});
