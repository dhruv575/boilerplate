import { expect, type Page, test } from "@playwright/test";

import { signInDemo } from "./helpers";

/**
 * Scrolling to the end of a long page must not move anything (mobile-web: static document height).
 * Regression: Discover jumped ~190px at the bottom on iOS Chrome as the document height changed there.
 */
async function scrollToEndWatchingShifts(page: Page) {
  await page.waitForLoadState("networkidle");
  await page.evaluate(() => {
    const w = window as unknown as { shifts: number[]; heights: number[] };
    w.shifts = [];
    w.heights = [];
    new PerformanceObserver((list) => {
      for (const e of list.getEntries() as (PerformanceEntry & { value: number })[]) w.shifts.push(e.value);
    }).observe({ type: "layout-shift" });
  });
  for (let i = 0; i < 60; i++) {
    const done = await page.evaluate(() => {
      const w = window as unknown as { heights: number[] };
      w.heights.push(document.documentElement.scrollHeight);
      window.scrollBy(0, 160);
      return window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 1;
    });
    await page.waitForTimeout(40);
    if (done) break;
  }
  // Settle at the very bottom (lazy images, observers).
  await page.waitForTimeout(600);
  const { shifts, heights, end } = await page.evaluate(() => {
    const w = window as unknown as { shifts: number[]; heights: number[] };
    return { ...w, end: document.documentElement.scrollHeight };
  });
  expect(
    shifts.filter((v) => v > 0.01),
    "layout shifts while scrolling",
  ).toEqual([]);
  expect(new Set([...heights, end]).size, `document height changed while scrolling: ${[...new Set([...heights, end])].join(" -> ")}`).toBe(1);
}

test("Discover: no layout shift scrolling to the bottom (signed in)", async ({ page }) => {
  await page.goto("/");
  await signInDemo(page);
  await page.goto("/");
  await scrollToEndWatchingShifts(page);
});

test("Post: no layout shift scrolling to the bottom", async ({ page, request }) => {
  // Not anyPostId(): rating specs edit that post in parallel, and a refetch mid-scroll changes its height.
  const d = await (await request.get("/api/feed")).json();
  await page.goto(`/p/${(d.trending[1] ?? d.latest[1]).id}`);
  await scrollToEndWatchingShifts(page);
});

test("Discover: the tail ends just below the last section (no oversized gap above the tab bar)", async ({ page }) => {
  test.skip((page.viewportSize()?.width ?? 1280) >= 720, "phone layout");
  await page.goto("/");
  await page.waitForLoadState("networkidle");
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  const gap = await page.evaluate(() => {
    const last = [...document.querySelectorAll("main section")].at(-1)!.getBoundingClientRect().bottom;
    const bar = document.querySelector('nav[aria-label="Primary"].fixed')!.getBoundingClientRect().top;
    return bar - last;
  });
  expect(gap).toBeGreaterThanOrEqual(0);
  expect(gap).toBeLessThan(64);
});
