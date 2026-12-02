/** The design canvas never ships: /canvas 404s and the production bundle has no canvas code. */
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { expect, test } from "@playwright/test";

// Strings only the canvas modules contain (channel name, endpoint, fixture params).
const MARKERS = ["starter-design-canvas", "__canvas/tokens", "starter-canvas-draft", "Canvas fixture", "data-pseudo"];

test("/canvas is a 404 and no canvas code is in the production bundle", async ({ request }, info) => {
  test.skip(info.project.name !== "desktop", "one project is enough");
  for (const path of ["/canvas", "/canvas/components", "/canvas/fail"]) expect((await request.get(path)).status(), path).toBe(404);
  const dir = "build/client/assets";
  const files = readdirSync(dir).filter((f) => /\.(js|css)$/.test(f));
  expect(files.length).toBeGreaterThan(0);
  for (const f of files) {
    const text = readFileSync(join(dir, f), "utf8");
    for (const m of MARKERS) expect(text.includes(m), `${f} contains "${m}"`).toBe(false);
  }
});
