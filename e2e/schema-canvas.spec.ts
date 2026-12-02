import { expect, test } from "@playwright/test";

/**
 * Dev-only schema canvas (/schema) against `vite dev` on port 5183 (the "schema" project in
 * playwright.config.ts). Counts come from the plugin's live pragma introspection.
 */
type Payload = { current: { tables: { name: string; fks: unknown[] }[] } };

test("schema canvas renders every table and one edge per foreign key", async ({ page, request }) => {
  const data = (await (await request.get("/__schema/schema")).json()) as Payload;
  const fks = data.current.tables.reduce((n, t) => n + t.fks.length, 0);
  expect(data.current.tables.length).toBeGreaterThan(5);
  await page.goto("/schema");
  await expect(page.locator("[data-table]")).toHaveCount(data.current.tables.length);
  for (const t of data.current.tables) await expect(page.locator(`[data-table="${t.name}"]`)).toBeVisible();
  await expect(page.locator('[data-edge="fk"]')).toHaveCount(fks);
  await expect(page.locator("[data-schema-counts]")).toContainText(`${fks} foreign keys`);
});

test("inspect panel shows indexes, triggers, sample rows and server queries with plans", async ({ page }) => {
  await page.goto("/schema");
  await page.getByRole("button", { name: "rating table" }).click();
  const panel = page.getByRole("complementary", { name: "Inspect" });
  await expect(panel.getByRole("heading", { name: "rating", exact: true })).toBeVisible();
  await expect(panel).toContainText("rating_counter_ai");
  await expect(panel).toContainText("rating_post_idx");
  await expect(panel.locator("table")).toBeVisible();
  await expect(panel.locator("[data-query]").first()).toContainText(/src\/server\/.+\.ts:\d+/);
  await expect(panel.getByLabel("Query plan").first()).toBeVisible();
  // Column view: queries and indexes using the column.
  await panel.getByRole("button", { name: /^stars/ }).click();
  await expect(panel.getByRole("heading", { name: "rating.stars" })).toBeVisible();
});

test("migration timeline steps back to an earlier schema", async ({ page }) => {
  await page.goto("/schema");
  await page.getByRole("button", { name: "0001_auth" }).click();
  await expect(page.locator("[data-table]")).toHaveCount(4);
  await page.getByRole("button", { name: "Live database" }).click();
  await expect(page.locator('[data-table="collection_item"]')).toBeVisible();
});
