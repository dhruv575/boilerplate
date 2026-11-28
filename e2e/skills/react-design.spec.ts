/**
 * react-design accessibility checks with axe-core on every route, in both projects (phone dark,
 * desktop light), plus visible focus. Titles carry the checklist id (lint/coverage.json).
 */
import { AxeBuilder } from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

import { signInDemo } from "../helpers";
import { routes, settle } from "./routes";

test("D14 / D15 / D16 / U30 axe: no WCAG 2.1 AA violations (contrast, names, labels, landmarks) on any route", async ({ page, request }) => {
  test.setTimeout(120_000);
  const r = await routes(request);
  await page.goto("/");
  await signInDemo(page);
  const found: string[] = [];
  for (const path of [...r.public, ...r.signedIn]) {
    await page.goto(path);
    await settle(page);
    const res = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
      // Skeleton samples are inert placeholders, not content.
      .exclude("[inert]")
      .analyze();
    for (const v of res.violations)
      found.push(
        `${path} ${v.id} (${v.impact}): ${v.nodes
          .slice(0, 3)
          .map((n) => n.target.join(" "))
          .join(", ")}`,
      );
  }
  expect(found).toEqual([]);
});

test("D13 focus is visible on every element reached with Tab", async ({ page }) => {
  await page.goto("/");
  await settle(page);
  const missing: string[] = [];
  for (let i = 0; i < 12; i++) {
    await page.keyboard.press("Tab");
    const f = await page.evaluate(() => {
      const el = document.activeElement as HTMLElement | null;
      if (!el || el === document.body) return null;
      const cs = getComputedStyle(el);
      const ring = cs.outlineStyle !== "none" && Number.parseFloat(cs.outlineWidth) > 0;
      // A field may draw its ring on its wrapper (:focus-within), e.g. the search pill.
      const wrap = el.parentElement ? getComputedStyle(el.parentElement) : null;
      const wrapRing = !!wrap && (wrap.boxShadow !== "none" || (wrap.outlineStyle !== "none" && Number.parseFloat(wrap.outlineWidth) > 0));
      return { ring: ring || cs.boxShadow !== "none" || wrapRing, label: (el.getAttribute("aria-label") ?? el.textContent ?? el.tagName).trim().slice(0, 30) };
    });
    if (f && !f.ring) missing.push(f.label);
  }
  expect(missing).toEqual([]);
});

test("D15 accent fills: the accent button label passes axe color-contrast in light and dark", async ({ page }) => {
  await page.goto("/");
  await settle(page);
  for (const colorScheme of ["light", "dark"] as const) {
    await page.emulateMedia({ colorScheme });
    await page.evaluate(() => {
      document.getElementById("accent-probe")?.remove();
      const b = document.createElement("button");
      b.id = "accent-probe";
      b.className = "bg-accent text-accent-fg";
      b.style.cssText = "position:fixed;top:8px;left:8px;z-index:99999;padding:8px 12px;font-size:14px;font-weight:500";
      b.textContent = "Accent label";
      document.body.appendChild(b);
    });
    const res = await new AxeBuilder({ page }).include("#accent-probe").withRules(["color-contrast"]).analyze();
    expect(
      res.passes.map((p) => p.id),
      `${colorScheme}: axe evaluated the probe`,
    ).toContain("color-contrast");
    expect(res.violations, `${colorScheme}: accent label contrast`).toEqual([]);
  }
});
