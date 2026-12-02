/**
 * bun run shots:canvas — full design canvas screenshots for agents to review, into docs/design/canvas/.
 * Uses a running dev server on :5174 (bun run e2e:canvas starts one) or starts `vite dev` itself.
 *
 *   board.png              every section, fit to the window
 *   section-<id>.png       one section at a readable zoom
 *   theme-panel.png        the docked theme panel
 *   preset-<id>.png        the Article section with a preset applied (frames re-themed live)
 */
import { mkdirSync } from "node:fs";

import { chromium, type Page } from "@playwright/test";

import { SECTIONS } from "../src/client/canvas/scenarios";

const ORIGIN = "http://localhost:5174";
const OUT = process.argv[2] ?? "docs/design/canvas";
mkdirSync(OUT, { recursive: true });

const up = () =>
  fetch(`${ORIGIN}/__canvas/tokens`)
    .then((r) => r.ok)
    .catch(() => false);
let server: ReturnType<typeof Bun.spawn> | null = null;
if (!(await up())) {
  server = Bun.spawn(["bunx", "vite", "dev", "--port", "5174", "--strictPort", "--bypass-lock"], { stdout: "ignore", stderr: "inherit" });
  for (let i = 0; i < 120 && !(await up()); i++) await Bun.sleep(1000);
}

const windows = process.platform === "win32" && !process.env.CI;
const browser = await chromium.launch(windows ? { executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe" } : {});
const page = await browser.newPage({ viewport: { width: 2400, height: 1500 }, colorScheme: "light" });

async function board(query: string) {
  await page.goto(`${ORIGIN}/canvas${query}`);
  await page.evaluate(() => localStorage.removeItem("starter-canvas-draft"));
  await page.reload();
  await page.locator('[data-board-ready="true"]').waitFor({ timeout: 600_000 });
  await fit(page);
}
async function fit(p: Page) {
  await p.getByRole("button", { name: "Fit", exact: true }).click();
  await p.waitForTimeout(400);
}

await board("");
await page.screenshot({ path: `${OUT}/board.png` });
await page.locator("[data-theme-panel]").screenshot({ path: `${OUT}/theme-panel.png` });
for (const s of SECTIONS) {
  await board(`?section=${s.id}`);
  await page.screenshot({ path: `${OUT}/section-${s.id}.png` });
}
await board("?section=components&device=desktop");
await page.screenshot({ path: `${OUT}/section-components.png` });

await board(`?section=${(SECTIONS.find((s) => s.id === "post") ?? SECTIONS[0]!).id}`);
for (const id of ["warm", "mono", "playful"]) {
  await page.locator(`[data-preset="${id}"]`).click();
  await page.waitForTimeout(1500); // fonts
  await page.screenshot({ path: `${OUT}/preset-${id}.png` });
}
await page.evaluate(() => localStorage.removeItem("starter-canvas-draft"));
await browser.close();
// On Windows `bunx` leaves vite running as a child; kill the whole tree so the script exits.
if (server) {
  if (process.platform === "win32") Bun.spawnSync(["taskkill", "/F", "/T", "/PID", String(server.pid)]);
  else server.kill();
}
console.log(`saved to ${OUT}`);
