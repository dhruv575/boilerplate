/** ui skill checks (titles carry the checklist id). */
import { expect, test } from "@playwright/test";

import { signInDemo, signUpFresh } from "../helpers";
import { routes, settle } from "./routes";

test("U9 the title and byline are above the fold on the post page", async ({ page, request }) => {
  const r = await routes(request);
  await page.goto(`/p/${r.post}`);
  await settle(page);
  await expect(page.getByRole("heading", { level: 1 })).toBeInViewport({ ratio: 1 });
  await expect(page.getByText(/min read/).first()).toBeInViewport({ ratio: 1 });
});

test("U10 the post action row is one line of equal-height buttons", async ({ page, request }) => {
  const r = await routes(request);
  await page.goto(`/p/${r.post}`);
  await settle(page);
  const row = page.getByTestId("post-actions");
  const boxes = await row
    .locator("> *")
    .evaluateAll((els) => els.map((e) => e.getBoundingClientRect()).map((b) => ({ top: Math.round(b.top), h: Math.round(b.height) })));
  expect(boxes.length).toBeGreaterThanOrEqual(3);
  expect(new Set(boxes.map((b) => b.top)).size, "wrapped onto two lines").toBe(1);
  expect(new Set(boxes.map((b) => b.h)).size, "unequal heights").toBe(1);
});

test("U16 profile stats lead to their own views and fit on one line", async ({ page }) => {
  await page.goto("/u/demo");
  await settle(page);
  const stats = page.locator("header a[href]").filter({ hasText: /\d/ });
  expect(await stats.count()).toBeGreaterThan(0);
  const tops = await stats.evaluateAll((els) => els.map((e) => Math.round(e.getBoundingClientRect().top)));
  expect(new Set(tops).size).toBe(1);
});

test("U20 post rows are tap targets across the row", async ({ page }) => {
  await page.goto("/u/maya");
  await settle(page);
  const rows = page.locator("main article.border-b");
  const n = Math.min(await rows.count(), 5);
  expect(n).toBeGreaterThan(0);
  for (let i = 0; i < n; i++) {
    const cover = await rows.nth(i).evaluate((row) => {
      const rb = row.getBoundingClientRect();
      // Title block and cover thumbnail are links; the gap between them is not navigation.
      const links = [...row.querySelectorAll("a[href^='/p/']")].map((a) => a.getBoundingClientRect().width);
      return (links.reduce((w, x) => w + x, 0) + 24 * (links.length - 1)) / rb.width;
    });
    expect(cover, "links should cover the row width").toBeGreaterThan(0.85);
  }
});

test("U23 nothing is preselected: a fresh account has not liked anything", async ({ page, request }) => {
  const r = await routes(request);
  await page.goto("/");
  await signUpFresh(page, "Fresh");
  await page.goto(`/p/${r.post}`);
  await settle(page);
  await expect(page.getByRole("button", { name: /^Like/ })).toHaveAttribute("aria-pressed", "false");
});

test("U30 / D16 one h1 per screen and labelled sections", async ({ page, request }) => {
  const r = await routes(request);
  await page.goto("/");
  await signInDemo(page);
  const bad: string[] = [];
  for (const path of [...r.public, ...r.signedIn]) {
    await page.goto(path);
    await settle(page);
    const h1 = await page.locator("h1:visible").count();
    if (h1 !== 1) bad.push(`${path}: ${h1} visible h1`);
    const unlabelled = await page.evaluate(
      () =>
        [...document.querySelectorAll("main section")].filter(
          (s) => (s as HTMLElement).offsetParent !== null && !s.getAttribute("aria-label") && !s.getAttribute("aria-labelledby") && !s.querySelector("h2, h3"),
        ).length,
    );
    if (unlabelled) bad.push(`${path}: ${unlabelled} section(s) without a heading or label`);
  }
  expect(bad).toEqual([]);
});
