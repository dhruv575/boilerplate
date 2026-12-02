#!/usr/bin/env bun
/**
 * bun seed/og-default.ts — regenerate public/og.jpg (the site-wide 1200x630 share card) from the
 * app name and tagline. Needs Chrome/Chromium (PLAYWRIGHT_CHROMIUM or the system Chrome).
 *
 *   bun seed/og-default.ts [--name Starter] [--tagline "A simple place to write"]
 *
 * Run it again after renaming the app (CUSTOMIZE.md phase 3).
 */
import { chromium } from "@playwright/test";

const args = process.argv.slice(2);
const opt = (k: string, d: string) => (args.includes(k) ? args[args.indexOf(k) + 1]! : d);
const name = opt("--name", "Starter");
const tagline = opt("--tagline", "A simple place to write");
const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;");

const fontB64 = async (w: string) => Buffer.from(await Bun.file(`public/og-fonts/Geist-${w}.ttf`).arrayBuffer()).toString("base64");
const fonts = { Regular: await fontB64("Regular"), SemiBold: await fontB64("SemiBold") };

const html = `<!doctype html><html><head><style>
@font-face{font-family:Geist;src:url(data:font/ttf;base64,${fonts.Regular});font-weight:400}
@font-face{font-family:Geist;src:url(data:font/ttf;base64,${fonts.SemiBold});font-weight:600}
*{margin:0;box-sizing:border-box}
body{width:1200px;height:630px;background:#fff;color:#171717;font-family:Geist;display:flex;flex-direction:column;justify-content:space-between;padding:72px 80px;overflow:hidden}
.brand{display:flex;align-items:center;gap:16px;font-size:36px;font-weight:600;letter-spacing:-1px}
.mark{width:34px;height:34px;border-radius:17px;background:#171717}
h1{font-size:88px;line-height:1;font-weight:600;letter-spacing:-3.5px;max-width:960px}
p{margin-top:24px;font-size:30px;color:#6b6b6b}
</style></head><body>
<div class="brand"><div class="mark"></div>${esc(name)}</div>
<div><h1>${esc(tagline)}</h1><p>Write, publish, follow the writers you like.</p></div>
</body></html>`;

const browser = await chromium.launch({
  executablePath: process.env.PLAYWRIGHT_CHROMIUM ?? (process.platform === "win32" ? "C:/Program Files/Google/Chrome/Application/chrome.exe" : undefined),
});
const page = await browser.newPage({ viewport: { width: 1200, height: 630 } });
await page.setContent(html, { waitUntil: "load" });
await page.screenshot({ path: "public/og.jpg", type: "jpeg", quality: 82 });
await browser.close();
console.log(`public/og.jpg: ${(Bun.file("public/og.jpg").size / 1024).toFixed(0)} KB`);
