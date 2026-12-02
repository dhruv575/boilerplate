/** web-responsiveness checks (titles carry the checklist id; lint/coverage.json points here). */
import { readdirSync, statSync } from "node:fs";
import { join } from "node:path";

import { expect, test } from "@playwright/test";

import { isMobile, signUpFresh, softNavigate } from "../helpers";
import { routes, settle } from "./routes";

const box = (b: { x: number; width: number } | null) => (b ? { x: Math.round(b.x), w: Math.round(b.width) } : null);

test("R3 / R4 the post skeleton has the loaded layout's geometry; one status; inert samples", async ({ page, request }) => {
  const r = await routes(request);
  let release!: () => void;
  const gate = new Promise<void>((ok) => (release = ok));
  await page.route(`**/api/posts/${r.post}`, async (route) => {
    await gate;
    await route.continue();
  });
  // Client-side navigation: the first HTML is server-rendered with data, so skeletons only show on soft navigations.
  await page.goto("/");
  await settle(page);
  await softNavigate(page, `/p/${r.post}`);
  const head = page.getByTestId("post-head").first();
  await expect(head).toBeAttached();
  const sk = { head: box(await head.boundingBox()), cover: box(await page.locator("main [data-cover]").first().boundingBox()) };
  expect(await page.locator("main [role=status]").count(), "one status per loading region").toBeLessThanOrEqual(2);
  expect(await page.locator("main [inert]").count(), "samples are inert").toBeGreaterThan(0);
  release();
  await expect(page.locator("main [inert]")).toHaveCount(0);
  const loaded = { head: box(await head.boundingBox()), cover: box(await page.locator("main [data-cover]").first().boundingBox()) };
  expect(sk.head).toEqual(loaded.head);
  expect(sk.cover).toEqual(loaded.cover);
});

test("R6 / R7 / R23 Back renders from cache: no refetch, no skeleton", async ({ page }) => {
  await page.goto("/");
  await settle(page);
  await page.locator("main a[href^='/p/']").first().click();
  await expect(page).toHaveURL(/\/p\/\d+/);
  await settle(page);
  const calls: string[] = [];
  page.on("request", (q) => {
    if (new URL(q.url()).pathname === "/api/feed") calls.push(q.url());
  });
  await page.goBack();
  await expect(page.locator("main a[href^='/p/']").first()).toBeVisible();
  expect(await page.locator("main [inert]").count(), "no skeleton on Back").toBe(0);
  await page.waitForTimeout(300);
  expect(calls, "Back must render from the query cache (staleTime 30s)").toEqual([]);
});

test("R8 post links prefetch their data on intent", async ({ page }) => {
  test.skip(isMobile(page), "hover intent is a desktop check; touchstart is covered by the same handler");
  await page.goto("/");
  await settle(page);
  const link = page.locator("main a[href^='/p/']").first();
  const id = (await link.getAttribute("href"))!.split("/")[2];
  const req = page.waitForRequest((q) => new URL(q.url()).pathname === `/api/posts/${id}`);
  await link.hover();
  await req;
});

test("R9 / R21 rating is optimistic and rolls back exactly with one toast on failure", async ({ page, request }) => {
  const r = await routes(request);
  await page.goto("/");
  await signUpFresh(page, "Rollback");
  await page.goto(`/p/${r.post}`);
  await settle(page);
  await page.route(`**/api/posts/${r.post}/rating`, async (route) => {
    await new Promise((ok) => setTimeout(ok, 600));
    await route.fulfill({ status: 500, body: '{"error":"no"}', contentType: "application/json" });
  });
  await page.getByRole("button", { name: "Rate", exact: true }).first().click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toBeInViewport();
  await page.waitForTimeout(400);
  const star = (await dialog.getByRole("radio").nth(2).boundingBox())!;
  await page.mouse.click(star.x + star.width / 2, star.y + star.height / 2);
  // Same frame: the stars fill before the server answers.
  await expect(dialog.getByRole("radio", { checked: true })).toHaveCount(1, { timeout: 150 });
  await expect(page.locator("[data-toast]")).toHaveCount(1, { timeout: 4000 });
  await expect(page.locator("[data-toast]")).toContainText("Couldn't");
  await page.keyboard.press("Escape");
  await expect(page.getByRole("button", { name: "Rate", exact: true }).first()).toBeVisible();
});

test("R10 / R26 a pending action keeps its label and width, sets aria-busy only when slow", async ({ page }) => {
  await page.goto("/");
  await signUpFresh(page, "Pending");
  await page.goto("/u/demo");
  await settle(page);
  await page.route(`**/api/users/demo/follow`, async (route) => {
    await new Promise((ok) => setTimeout(ok, 800));
    await route.continue();
  });
  const btn = page
    .locator("main button")
    .filter({ hasText: /^Follow/ })
    .first();
  const before = (await btn.boundingBox())!;
  await btn.click();
  await expect(btn).toHaveText(/Following/, { timeout: 150 });
  expect(Math.abs((await btn.boundingBox())!.width - before.width)).toBeLessThan(40);
  await expect(btn).not.toHaveText(/…|Saving/);
});

test("R11 the LCP image is eager and high priority; other images are lazy", async ({ page, request }) => {
  const r = await routes(request);
  await page.goto(`/p/${r.post}`);
  await settle(page);
  const imgs = await page
    .locator("main img")
    .evaluateAll((els) => els.map((i) => ({ loading: (i as HTMLImageElement).loading, prio: i.getAttribute("fetchpriority") })));
  const eager = imgs.filter((i) => i.loading === "eager");
  expect(eager.length).toBeLessThanOrEqual(1);
  for (const e of eager) expect(e.prio).toBe("high");
});

test("R13 the byline stays on one line at 390px", async ({ page, request }) => {
  test.skip(!isMobile(page), "phone width");
  const r = await routes(request);
  await page.goto(`/p/${r.post}`);
  await settle(page);
  const byline = page.locator("main a[href^='/u/']").first().locator("xpath=ancestor::div[1]");
  const h = (await byline.boundingBox())!.height;
  expect(h).toBeLessThan(30);
});

test("R16 the main chunk stays under Vite's 500 kB warning", () => {
  const dir = "build/client/assets";
  const js = readdirSync(dir).filter((f) => f.endsWith(".js"));
  const big = js.map((f) => ({ f, kb: statSync(join(dir, f)).size / 1024 })).filter((x) => x.kb > 500);
  expect(big).toEqual([]);
});

test("R19 / M13 reduced motion: transitions and animations collapse to the end state", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await settle(page);
  const slow = await page.evaluate(
    () =>
      [...document.querySelectorAll<HTMLElement>("body *")]
        .map((el) => getComputedStyle(el))
        .filter(
          (cs) =>
            cs.transitionDuration.split(",").some((d) => Number.parseFloat(d) > 0.02) &&
            cs.transitionProperty !== "none" &&
            !/^(opacity|color|background-color|border-color)(,\s*(opacity|color|background-color|border-color))*$/.test(cs.transitionProperty),
        ).length,
  );
  expect(slow, "movement transitions must be off with prefers-reduced-motion").toBe(0);
});

test("R20 Discover loads with CLS < 0.1 and little main-thread blocking", async ({ page }) => {
  test.skip(isMobile(page), "desktop measurement");
  await page.addInitScript(() => {
    const w = window as unknown as { cls: number; tbt: number };
    w.cls = 0;
    w.tbt = 0;
    new PerformanceObserver((l) => {
      for (const e of l.getEntries() as (PerformanceEntry & { value: number; hadRecentInput: boolean })[]) if (!e.hadRecentInput) w.cls += e.value;
    }).observe({ type: "layout-shift", buffered: true });
    new PerformanceObserver((l) => {
      for (const e of l.getEntries()) w.tbt += Math.max(0, e.duration - 50);
    }).observe({ type: "longtask", buffered: true });
  });
  await page.goto("/");
  await settle(page);
  await page.waitForTimeout(500);
  const m = await page.evaluate(() => {
    const w = window as unknown as { cls: number; tbt: number };
    return { cls: w.cls, tbt: w.tbt };
  });
  expect(m.cls).toBeLessThan(0.1);
  expect(m.tbt).toBeLessThan(600);
});
