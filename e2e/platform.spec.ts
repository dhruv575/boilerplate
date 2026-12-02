import { expect, test } from "@playwright/test";

import { anyPostId, softNavigate } from "./helpers";

test("missing assets are real 404s (never the HTML shell); unknown pages 404", async ({ request }) => {
  const asset = await request.get("/assets/Discover-doesnotexist.js");
  expect(asset.status()).toBe(404);
  expect(asset.headers()["content-type"] ?? "").not.toContain("text/html");
  expect((await request.get("/no-such-page-xyz")).status()).toBe(404);
});

test("server-rendered SEO and OG meta on post pages; the card route answers", async ({ request }) => {
  const id = await anyPostId(request);
  const html = await (await request.get(`/p/${id}`)).text();
  expect(html).toMatch(/<link rel="canonical" href="[^"]+\/p\/\d+"/);
  expect(html).toContain(`/og/p/${id}.png"`);
  expect(html).toMatch(/<meta name="twitter:card" content="summary_large_image"\/?>/);
  const card = await request.get(`/og/p/${id}.png`, { maxRedirects: 0 });
  expect([200, 302]).toContain(card.status());
});

test("version skew: a deleted chunk reloads once and the page still opens", async ({ page, request }) => {
  const id = await anyPostId(request);
  let failed = 0;
  let loads = 0;
  page.on("load", () => {
    loads++;
  });
  await page.route(/\/assets\/(post|Post)-\w{8}\.js$/, (route) => (failed++ === 0 ? route.fulfill({ status: 404, body: "gone" }) : route.continue()));
  await page.goto("/");
  await softNavigate(page, `/p/${id}`);
  await expect(page.getByRole("heading", { name: "Notes" })).toBeVisible({ timeout: 15_000 });
  expect(loads).toBeLessThanOrEqual(2); // at most one recovery reload
  await expect(page.getByText("Unexpected Application Error")).toHaveCount(0);
});

test("version skew: a chunk that stays missing falls back to the server-rendered page", async ({ page, request }) => {
  // React Router reloads the document when a route module fails to import; the Worker renders
  // the page, so the visitor still sees it (RouteError's update screen covers other chunk errors).
  const id = await anyPostId(request);
  await page.route(/\/assets\/(post|Post)-\w{8}\.js$/, (route) => route.fulfill({ status: 404, body: "gone" }));
  await page.goto("/");
  await softNavigate(page, `/p/${id}`);
  await expect(page).toHaveURL(new RegExp(`/p/${id}$`));
  await expect(page.locator("main h1")).toBeVisible({ timeout: 15_000 });
  await expect(page.getByText("Unexpected Application Error")).toHaveCount(0);
});
