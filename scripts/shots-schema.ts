/**
 * bun run shots:schema — screenshots of the dev-only schema canvas into docs/design/schema/.
 * Starts `vite dev` on port 5184 unless an origin is given (e.g. a running `bun run dev`).
 *
 *   bun scripts/shots-schema.ts [origin] [outDir]
 */
import { existsSync, mkdirSync } from "node:fs";

import { chromium } from "@playwright/test";

const [given, out = "docs/design/schema"] = process.argv.slice(2);
const origin = given ?? "http://localhost:5184";
if (!existsSync(out)) mkdirSync(out, { recursive: true });

const up = async () => (await fetch(`${origin}/__schema/layout`).catch(() => null))?.ok ?? false;
let server: ReturnType<typeof Bun.spawn> | null = null;
if (!given && !(await up())) {
  server = Bun.spawn(["bunx", "vite", "dev", "--port", "5184", "--strictPort", "--bypass-lock"], { stdout: "ignore", stderr: "inherit" });
  for (let i = 0; i < 120 && !(await up()); i++) await Bun.sleep(500);
}

// Locally on Windows use the installed Chrome (as playwright.config.ts does).
const executablePath = process.platform === "win32" && !process.env.CI ? "C:/Program Files/Google/Chrome/Application/chrome.exe" : undefined;
const browser = await chromium.launch({ executablePath });
try {
  for (const colorScheme of ["light", "dark"] as const) {
    const page = await browser.newPage({ viewport: { width: 1600, height: 1000 }, deviceScaleFactor: 2, colorScheme });
    await page.goto(`${origin}/schema`);
    await page.locator("[data-table]").first().waitFor({ timeout: 60_000 });
    await page.waitForTimeout(400);
    await page.screenshot({ path: `${out}/overview-${colorScheme}.png` });
    if (colorScheme === "light") {
      await page.getByRole("button", { name: "comment table" }).click();
      await page.locator("[data-query]").first().waitFor();
      await page.waitForTimeout(300);
      await page.screenshot({ path: `${out}/inspect-comment.png` });
      await page.getByRole("button", { name: "Close" }).click();
      await page.getByRole("button", { name: "0005_counters" }).click();
      await page.waitForTimeout(300);
      await page.screenshot({ path: `${out}/timeline-0005.png` });
    }
    await page.close();
  }
  console.log(`saved to ${out}`);
} finally {
  await browser.close();
  // bunx spawns Vite as a child: kill the whole tree.
  if (server && process.platform === "win32") Bun.spawnSync(["taskkill", "/F", "/T", "/PID", String(server.pid)]);
  else server?.kill();
}
process.exit(0);
