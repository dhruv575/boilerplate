/**
 * Article header, action row and the rate -> note card sheet at 390x664 dark, plus a short
 * video of rate -> note -> save. A fresh account each run (nothing rated yet).
 *
 *   bun scripts/shots-rate.ts <origin> <outDir> [articleId]
 */
import { mkdirSync, readdirSync, renameSync } from "node:fs";

import { chromium } from "@playwright/test";

const [origin = "http://localhost:5173", out = "docs/design/shots", idArg] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const browser = await chromium.launch(process.platform === "win32" ? { executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe" } : {});
const opts = { viewport: { width: 390, height: 664 }, deviceScaleFactor: 2, colorScheme: "dark" as const, isMobile: true, hasTouch: true };

async function account() {
  const ctx = await browser.newContext({ ...opts, recordVideo: { dir: `${out}/.video`, size: { width: 390, height: 664 } } });
  const email = `shots-${Date.now()}@example.com`;
  const res = await ctx.request.post(`${origin}/api/auth/sign-up/email`, { data: { email, password: "shots-password-1", name: "Shots" }, headers: { origin } });
  if (!res.ok()) throw new Error(`sign-up failed: ${res.status()}`);
  return ctx;
}
const ctx = await account();
const id = idArg ?? (await (await ctx.request.get(`${origin}/api/discover`)).json()).lead?.id;
const page = await ctx.newPage();
await page.goto(`${origin}/a/${id}`);
await page.getByTestId("article-head").waitFor();
await page.waitForTimeout(900);
await page.screenshot({ path: `${out}/article-unrated.png` });

await page.getByRole("button", { name: "Rate", exact: true }).first().click();
await page.waitForTimeout(700);
await page.screenshot({ path: `${out}/star-sheet.png` });
await page.getByRole("dialog").getByRole("radio").nth(3).click();
await page.waitForTimeout(800);
await page.screenshot({ path: `${out}/note-sheet.png` });
// Keyboard-like reduced viewport: the card rides above it.
await page.setViewportSize({ width: 390, height: 420 });
await page.waitForTimeout(500);
await page.screenshot({ path: `${out}/note-sheet-keyboard.png` });
await page.getByPlaceholder("What made this worth reading?").pressSequentially("Sharp on the incentives, and the charts actually explain it.", { delay: 25 });
await page.waitForTimeout(300);
await page.screenshot({ path: `${out}/note-sheet-typed.png` });
await page.setViewportSize({ width: 390, height: 664 });
await page.getByRole("dialog").getByRole("button", { name: "Save" }).click();
await page.waitForTimeout(600);
await page.screenshot({ path: `${out}/note-saved.png` });
await page.waitForTimeout(1600);
await page.screenshot({ path: `${out}/article-rated.png` });
await page.screenshot({ path: `${out}/article-header.png`, clip: { x: 0, y: 0, width: 390, height: 220 } });
await ctx.close();
const vids = readdirSync(`${out}/.video`).filter((f) => f.endsWith(".webm"));
if (vids[0]) renameSync(`${out}/.video/${vids[0]}`, `${out}/rate-note-save.webm`);
await browser.close();
console.log(`saved to ${out} (article ${id})`);
