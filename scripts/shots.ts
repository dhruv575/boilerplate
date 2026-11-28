/**
 * Polish-pass screenshots of a profile at 390x664 dark: the owner's /account and the same
 * reader's /u/:handle as a signed-out visitor.
 *
 *   bun scripts/shots.ts <origin> <outDir> <email> <password>
 */
import { chromium } from "@playwright/test";

const [origin = "http://localhost:5173", out = "docs/design/shots", email = "demo@stxcks.local", password = "stxcks-demo"] = process.argv.slice(2);
const browser = await chromium.launch();
const opts = { viewport: { width: 390, height: 664 }, deviceScaleFactor: 2, colorScheme: "dark" as const, isMobile: true, hasTouch: true };

const owner = await browser.newContext(opts);
const res = await owner.request.post(`${origin}/api/auth/sign-in/email`, { data: { email, password }, headers: { origin } });
if (!res.ok()) throw new Error(`sign-in failed: ${res.status()}`);
const handle = (await (await owner.request.get(`${origin}/api/session`)).json()).user.handle as string;
const page = await owner.newPage();
await page.goto(`${origin}/account`);
await page.locator("[data-profile-section] h2").first().waitFor();
await page.waitForTimeout(800);
await page.screenshot({ path: `${out}/me-owner.png` });
await page.screenshot({ path: `${out}/me-owner-full.png`, fullPage: true });

const visitor = await (await browser.newContext(opts)).newPage();
await visitor.goto(`${origin}/u/${handle}`);
await visitor.locator("[data-profile-section] h2").first().waitFor();
await visitor.waitForTimeout(800);
await visitor.screenshot({ path: `${out}/profile-visitor.png` });
await visitor.screenshot({ path: `${out}/profile-visitor-full.png`, fullPage: true });
await browser.close();
console.log(`saved to ${out} (handle ${handle})`);
