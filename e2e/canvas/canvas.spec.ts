/**
 * Design canvas (dev only): every frame renders without console errors or horizontal overflow,
 * a theme change reaches the frames, and Save round-trips through tokens.css.
 */
import { readFileSync, writeFileSync } from "node:fs";

import { expect, type Page, test } from "@playwright/test";

const TOKENS = "src/client/styles/tokens.css";

async function openBoard(page: Page, query = "") {
  await page.goto(`/canvas${query}`);
  await expect(page.locator("[data-board]")).toBeVisible();
  await expect(page.locator('[data-board][data-board-ready="true"]')).toBeAttached({ timeout: 280_000 });
}

/** A CSS custom property as computed inside one frame. */
const frameVar = (page: Page, frame: string, name: string) =>
  page
    .frameLocator(`[data-frame="${frame}"] iframe`)
    .locator("html")
    .evaluate((el, n) => getComputedStyle(el).getPropertyValue(n).trim(), name);

test("every frame renders without console errors or horizontal overflow", async ({ page }) => {
  const boardErrors: string[] = [];
  page.on("pageerror", (e) => boardErrors.push(e.message));
  await openBoard(page);
  const frames = await page.locator("[data-frame]").evaluateAll((els) =>
    els.map((e) => ({
      id: e.getAttribute("data-frame"),
      state: e.getAttribute("data-state"),
      errors: e.getAttribute("data-error-text") ?? "",
      overflow: e.getAttribute("data-overflow") === "true",
      expectErrors: e.hasAttribute("data-expect-errors"),
    })),
  );
  expect(frames.length).toBeGreaterThan(60);
  const bad = frames.filter((f) => f.state !== "ready" || f.overflow || (!f.expectErrors && f.errors));
  expect(bad, JSON.stringify(bad, null, 2)).toEqual([]);
  expect(boardErrors).toEqual([]);
});

test("a theme change propagates into the frames, and Save round-trips through tokens.css", async ({ page }) => {
  const original = readFileSync(TOKENS, "utf8");
  try {
    await openBoard(page, "?section=article&device=phone");
    const frame = "article-unrated:phone";
    expect(await frameVar(page, frame, "--accent")).toBe("#2563eb");

    // Edit one color: the frame picks it up without a reload.
    const accent = page.locator('[data-color="accent"] input:not([type=color])');
    await accent.fill("#0a7d3b");
    await expect.poll(() => frameVar(page, frame, "--accent")).toBe("#0a7d3b");

    // A preset changes several tokens at once, including the radius scale.
    await page.locator('[data-preset="mono"]').click();
    await expect.poll(() => frameVar(page, frame, "--radius")).toBe("2px");
    await expect.poll(() => frameVar(page, frame, "--font-family")).toContain("Geist Mono");

    // Save writes the file; the endpoint reads back what it wrote.
    await page.getByRole("button", { name: "Save", exact: true }).click();
    await expect(page.getByRole("status").filter({ hasText: "Saved to src/client/styles/tokens.css" })).toBeVisible();
    const saved = readFileSync(TOKENS, "utf8");
    expect(saved).toContain("--radius: 2px;");
    expect(saved).toContain('--font-family: "Geist Mono", ui-monospace, monospace;');
    const api = await (await page.request.get("/__canvas/tokens")).json();
    expect(api.tokens.font).toBe("geist-mono");

    // Invalid input is refused and the file is untouched.
    const bad = await page.request.post("/__canvas/tokens", { data: { ...api.tokens, radius: 99 } });
    expect(bad.status()).toBe(422);
    expect(readFileSync(TOKENS, "utf8")).toBe(saved);
  } finally {
    writeFileSync(TOKENS, original);
    await page.evaluate(() => localStorage.removeItem("stxcks-canvas-draft")).catch(() => {});
  }
});

test("the component sheet renders every registry entry", async ({ page }) => {
  await page.goto("/canvas/components?fixture=signed-in");
  await expect(page.getByRole("heading", { name: "Components", level: 1 })).toBeVisible();
  const names = await page.locator("[data-component]").evaluateAll((els) => els.map((e) => e.getAttribute("data-component")));
  const registry = readFileSync("src/client/canvas/registry.tsx", "utf8");
  const expected = [...registry.matchAll(/name:\s*"(\w+)",\s*file:/g)].map((m) => m[1]);
  expect(names).toEqual(expected);
});
