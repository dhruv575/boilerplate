import { expect, test } from "@playwright/test";

import { anyArticleId, softNavigate } from "./helpers";

test("missing assets are real 404s (never the HTML shell); unknown pages 404", async ({ request }) => {
  const asset = await request.get("/assets/Discover-doesnotexist.js");
  expect(asset.status()).toBe(404);
  expect(asset.headers()["content-type"] ?? "").not.toContain("text/html");
  expect((await request.get("/no-such-page-xyz")).status()).toBe(404);
});

test("server-rendered SEO and OG meta on article pages; the card route answers", async ({ request }) => {
  const id = await anyArticleId(request);
  const html = await (await request.get(`/a/${id}`)).text();
  expect(html).toMatch(/<link rel="canonical" href="[^"]+\/a\/\d+"/);
  expect(html).toContain(`/og/a/${id}.png"`);
  expect(html).toContain(`<meta name="twitter:card" content="summary_large_image">`);
  const card = await request.get(`/og/a/${id}.png`, { maxRedirects: 0 });
  expect([200, 302]).toContain(card.status());
});

test("version skew: a deleted chunk reloads once and the page still opens", async ({ page, request }) => {
  const id = await anyArticleId(request);
  let failed = 0;
  let loads = 0;
  page.on("load", () => {
    loads++;
  });
  await page.route(/\/assets\/Article-[\w-]+\.js/, (route) => (failed++ === 0 ? route.fulfill({ status: 404, body: "gone" }) : route.continue()));
  await page.goto("/");
  await softNavigate(page, `/a/${id}`);
  await expect(page.getByRole("heading", { name: "Notes from readers" })).toBeVisible({ timeout: 15_000 });
  expect(loads).toBe(2);
  await expect(page.getByText("Unexpected Application Error")).toHaveCount(0);
});

test("version skew: a chunk that stays missing shows the update screen", async ({ page, request }) => {
  const id = await anyArticleId(request);
  await page.route(/\/assets\/Article-[\w-]+\.js/, (route) => route.fulfill({ status: 404, body: "gone" }));
  await page.goto("/");
  await softNavigate(page, `/a/${id}`);
  await expect(page.getByRole("heading", { name: "Stxcks was updated" })).toBeVisible({ timeout: 15_000 });
  await expect(page.getByRole("button", { name: "Reload" })).toBeVisible();
});
