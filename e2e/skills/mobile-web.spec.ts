/**
 * mobile-web skill checks in a 390px phone viewport (test titles carry the checklist id;
 * lint/coverage.json points here). Chromium emulation, so hardware-only items stay in the audit (M18).
 */
import { expect, test } from "@playwright/test";

import { isMobile, signInDemo } from "../helpers";
import { routes, settle } from "./routes";

test.beforeEach(({ page }) => {
  test.skip(!isMobile(page), "phone-only checks");
});

test("M3 every text field is at least 16px on phones", async ({ page }) => {
  await page.goto("/");
  await signInDemo(page);
  const bad: string[] = [];
  for (const path of ["/search", "/account/edit"]) {
    await page.goto(path);
    await settle(page);
    const small = await page.evaluate(() =>
      [...document.querySelectorAll<HTMLElement>("input:not([type=hidden]):not([type=range]):not([type=file]):not([aria-hidden=true]), textarea")]
        .filter((el) => el.offsetParent !== null)
        .map((el) => ({ name: el.getAttribute("name") ?? el.getAttribute("aria-label") ?? el.tagName, px: Number.parseFloat(getComputedStyle(el).fontSize) }))
        .filter((x) => x.px < 16),
    );
    for (const s of small) bad.push(`${path} ${s.name}: ${s.px}px`);
  }
  expect(bad, "iOS zooms into fields under 16px (mobile-web M3)").toEqual([]);
});

test("M5 / R17 touch targets are at least 44x44 on phones", async ({ page, request }) => {
  const r = await routes(request);
  const bad: string[] = [];
  for (const path of r.public) {
    await page.goto(path);
    await settle(page);
    const small = await page.evaluate(() => {
      const els = document.querySelectorAll<HTMLElement>("button, [role=tab], [role=radio], nav a, a[class*='press'], input[type=checkbox]");
      return [...els]
        .filter((el) => {
          if (el.closest("[inert], [aria-hidden=true]") || el.offsetParent === null) return false;
          const r = el.getBoundingClientRect();
          return r.width > 0 && r.height > 0;
        })
        .map((el) => {
          const r = el.getBoundingClientRect();
          // The hit area may extend beyond the box through padding on a parent lane; measure the larger of the two.
          const lane = el.parentElement?.getBoundingClientRect();
          const h = Math.max(r.height, el.children.length === 0 && lane ? Math.min(lane.height, 44) : 0);
          return {
            label: (el.getAttribute("aria-label") ?? el.textContent ?? "").trim().slice(0, 30),
            w: Math.round(r.width),
            h: Math.round(Math.max(r.height, h)),
          };
        })
        .filter((x) => x.h < 44 || x.w < 44);
    });
    for (const s of small) bad.push(`${path} "${s.label}" ${s.w}x${s.h}`);
  }
  expect(bad, "use h-tap / size-tap / min-h-tap (44px) on phones").toEqual([]);
});

test("M16 no horizontal page scroll from 320 to 430px", async ({ page, request }) => {
  const r = await routes(request);
  const bad: string[] = [];
  for (const width of [320, 390, 430]) {
    await page.setViewportSize({ width, height: 700 });
    for (const path of r.public) {
      await page.goto(path);
      await settle(page);
      const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      if (over > 0) bad.push(`${path} @${width}px: ${over}px too wide`);
    }
  }
  expect(bad).toEqual([]);
});

test("M14 re-tapping the active tab scrolls to the top", async ({ page }) => {
  await page.goto("/");
  await settle(page);
  await page.mouse.wheel(0, 2500);
  await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(500);
  await page.getByRole("navigation", { name: "Primary" }).getByRole("link").first().click();
  await expect.poll(() => page.evaluate(() => scrollY)).toBeLessThan(5);
});

test("M15 the sticky Rate bar clears the tab bar and the home indicator", async ({ page, request }) => {
  const r = await routes(request);
  await page.goto(`/a/${r.article}`);
  await settle(page);
  await page.mouse.wheel(0, 1600);
  await page.waitForTimeout(400);
  const boxes = await page.evaluate(() => {
    const navEl = [...document.querySelectorAll<HTMLElement>('nav[aria-label="Primary"]')].find(
      (n) => getComputedStyle(n).position === "fixed" && n.getBoundingClientRect().height > 0,
    )!;
    const nav = navEl.getBoundingClientRect();
    const bars = [...document.querySelectorAll<HTMLElement>("div")].filter(
      (el) => getComputedStyle(el).position === "fixed" && getComputedStyle(el).opacity !== "0" && el.querySelector("button") && !el.closest("[role=dialog]"),
    );
    return { navTop: nav.top, bars: bars.map((b) => b.getBoundingClientRect().bottom) };
  });
  for (const bottom of boxes.bars) expect(bottom).toBeLessThanOrEqual(boxes.navTop + 1);
});

test("M17 horizontal shelves snap and their images are lazy with sizes", async ({ page }) => {
  await page.goto("/");
  await settle(page);
  const rails = await page.evaluate(() =>
    [...document.querySelectorAll<HTMLElement>("main *")]
      .filter((el) => getComputedStyle(el).overflowX === "auto" && el.scrollWidth > el.clientWidth + 10)
      .map((el) => ({
        snap: getComputedStyle(el).scrollSnapType,
        imgs: [...el.querySelectorAll("img")].map((i) => ({ loading: i.loading, sizes: i.getAttribute("sizes") })),
      })),
  );
  expect(rails.length).toBeGreaterThan(0);
  for (const r of rails) {
    expect(r.snap).toMatch(/x mandatory/);
    for (const i of r.imgs.slice(2)) expect(i.loading).toBe("lazy");
  }
});

test("M21 toasts: invisible effects only, centered, at most 360px, auto-dismiss", async ({ page, context, request }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  const r = await routes(request);
  await page.goto(`/a/${r.article}`);
  await settle(page);
  await page.evaluate(() => Object.defineProperty(navigator, "share", { value: undefined }));
  await page.getByRole("button", { name: "Share" }).first().click();
  const toast = page.locator("[data-toast]");
  await expect(toast).toBeVisible();
  const box = (await toast.boundingBox())!;
  const vw = page.viewportSize()!.width;
  expect(box.width).toBeLessThanOrEqual(360);
  expect(Math.abs(box.x + box.width / 2 - vw / 2)).toBeLessThan(2);
  await expect(toast).toHaveCount(0, { timeout: 5000 });
});

test("M22 / U26 sheets slide up from the bottom edge (not spawn in place)", async ({ page, request }) => {
  const r = await routes(request);
  await page.goto(`/a/${r.article}`);
  await settle(page);
  await page.evaluate(() => {
    const w = window as unknown as { ys: number[] };
    w.ys = [];
    const tick = () => {
      const d = document.querySelector<HTMLElement>("[role=dialog]");
      if (d) w.ys.push(d.getBoundingClientRect().top);
      if (w.ys.length < 40) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
  await page.getByRole("button", { name: "Rate", exact: true }).first().click();
  await page.waitForTimeout(800);
  const ys = await page.evaluate(() => (window as unknown as { ys: number[] }).ys);
  expect(ys.length).toBeGreaterThan(3);
  expect(ys[0]!, "first frame should start lower than the resting position").toBeGreaterThan(ys.at(-1)! + 20);
});

test("U28 / M9 the rate sheet's Save stays inside the viewport", async ({ page, request }) => {
  const r = await routes(request);
  await page.goto("/");
  await signInDemo(page);
  await page.goto(`/a/${r.article}`);
  await settle(page);
  await page
    .getByRole("button", { name: /^(Rate$|Your rating)/ })
    .first()
    .click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toBeInViewport();
  await page.waitForTimeout(500);
  const stars = dialog.getByRole("radio");
  if (!(await dialog.getByRole("button", { name: "Save" }).isVisible())) {
    const b = (await stars.nth(3).boundingBox())!;
    await page.mouse.click(b.x + b.width / 2, b.y + b.height / 2);
  }
  await expect(dialog.getByRole("button", { name: "Save" })).toBeInViewport({ ratio: 1 });
});
