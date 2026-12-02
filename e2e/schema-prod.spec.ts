import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { expect, test } from "@playwright/test";

/** The schema canvas is dev-only: the production build ships none of it and the Worker 404s /schema. */
test("production build has no schema canvas code and /schema is a 404", async ({ request }) => {
  const dir = "build/client/assets";
  const js = readdirSync(dir).filter((f) => /\.(js|css)$/.test(f));
  expect(js.length).toBeGreaterThan(0);
  for (const f of js) {
    const src = readFileSync(join(dir, f), "utf8");
    expect(src, f).not.toContain("__schema/");
    expect(src, f).not.toContain("SchemaPage");
    expect(src, f).not.toContain("--domain-catalog");
  }
  expect((await request.get("/schema")).status()).toBe(404);
  expect((await request.get("/__schema/schema")).status()).toBe(404);
});
