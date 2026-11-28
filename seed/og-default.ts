#!/usr/bin/env bun
/**
 * bun seed/og-default.ts — regenerate public/og.jpg (the site-wide 1200x630 share card)
 * from the LOCAL dev server's real covers. Needs `bun run dev` running and Chrome/Chromium
 * (PLAYWRIGHT_CHROMIUM or the system Chrome).
 *
 *   bun seed/og-default.ts [--base http://localhost:5173] [--ids 13854,13493,...]
 *
 * Covers are Substack post thumbnails, as shown in-app. Defaults lean to illustrations,
 * charts and objects rather than faces.
 */
import { chromium } from "@playwright/test";

const args = process.argv.slice(2);
const opt = (k: string, d: string) => (args.includes(k) ? args[args.indexOf(k) + 1] : d);
const base = opt("--base", "http://localhost:5173");
const ids = opt("--ids", "13493,13854,15617,897,15515,11812,16917,15555,15616,15556,13856,13855").split(",").map(Number);

const covers = await Promise.all(
  ids.map(async (id) => {
    const res = await fetch(`${base}/api/img/${id}?w=640`);
    if (!res.ok) throw new Error(`cover ${id}: ${res.status}`);
    return `data:${res.headers.get("content-type")};base64,${Buffer.from(await res.arrayBuffer()).toString("base64")}`;
  }),
);
const fontB64 = async (w: string) => Buffer.from(await Bun.file(`public/og-fonts/Geist-${w}.ttf`).arrayBuffer()).toString("base64");
const fonts = { Regular: await fontB64("Regular"), SemiBold: await fontB64("SemiBold") };
const font = (w: keyof typeof fonts) => fonts[w];

const html = `<!doctype html><html><head><style>
@font-face{font-family:Geist;src:url(data:font/ttf;base64,${font("Regular")});font-weight:400}
@font-face{font-family:Geist;src:url(data:font/ttf;base64,${font("SemiBold")});font-weight:600}
*{margin:0;box-sizing:border-box}
body{width:1200px;height:630px;background:#fff;color:#171717;font-family:Geist;display:flex;overflow:hidden}
.l{width:560px;padding:64px 0 60px 68px;display:flex;flex-direction:column;justify-content:space-between}
.brand{display:flex;align-items:center;gap:14px;font-size:34px;font-weight:600;letter-spacing:-1px}
.mark{display:flex;flex-direction:column;justify-content:space-between;width:32px;height:32px}
.mark b{height:7px;background:#171717;border-radius:3px}
h1{font-size:62px;line-height:1.02;font-weight:600;letter-spacing:-2.6px}
p{margin-top:18px;font-size:25px;line-height:1.4;color:#6b6b6b;max-width:440px}
.grid{flex:1;display:grid;grid-template-columns:repeat(3,1fr);gap:14px;padding:28px 28px 28px 0;transform:rotate(-4deg) translate(36px,-20px) scale(1.12);transform-origin:center}
.grid img{width:100%;aspect-ratio:3/2;object-fit:cover;border-radius:12px;outline:1px solid rgba(0,0,0,.06)}
.grid img:nth-child(3n+2){transform:translateY(46px)}
</style></head><body>
<div class="l"><div class="brand"><div class="mark"><b style="width:100%"></b><b style="width:75%"></b><b style="width:50%"></b></div>Stxcks</div>
<div><h1>What's worth reading on Substack</h1><p>Real ratings and notes from readers, across ${"1,000"}+ publications.</p></div></div>
<div class="grid">${[...covers, ...covers]
  .slice(0, 12)
  .map((c) => `<img src="${c}">`)
  .join("")}</div>
</body></html>`;

const browser = await chromium.launch({
  executablePath: process.env.PLAYWRIGHT_CHROMIUM ?? (process.platform === "win32" ? "C:/Program Files/Google/Chrome/Application/chrome.exe" : undefined),
});
const page = await browser.newPage({ viewport: { width: 1200, height: 630 } });
await page.setContent(html, { waitUntil: "load" });
await page.screenshot({ path: "public/og.jpg", type: "jpeg", quality: 82 });
await browser.close();
console.log(`public/og.jpg: ${(Bun.file("public/og.jpg").size / 1024).toFixed(0)} KB`);
