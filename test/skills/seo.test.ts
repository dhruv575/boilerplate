/**
 * SEO coverage (seo skill S1-S18): every public route's first HTML response carries the head tags
 * crawlers and unfurlers need, without JS. Test titles start with the checklist id.
 */
import { describe, expect, it } from "bun:test";

import { env } from "../harness";
import { BASE, call } from "../helpers";

describe("seo coverage of non-page routes (page HTML is checked in e2e/skills/seo.spec.ts)", () => {
  it("S14 llms.txt and S13 robots.txt answer with absolute sitemap links", async () => {
    const llms = await call("/llms.txt");
    expect(llms.status).toBe(200);
    expect(await llms.text()).toMatch(/sitemap/i);
    expect(await (await call("/robots.txt")).text()).toMatch(/^Sitemap: https?:\/\//m);
  });
});

describe("seo rules beyond the head tags", () => {
  it("S12 a sitemap error is a 503 with Retry-After and no-store, never an empty 200", async () => {
    const worker = (await import("../../src/server/index")).default;
    const broken = {
      ...env,
      DB: new Proxy(env.DB, {
        get: (t, k) =>
          k === "prepare"
            ? () => {
                throw new Error("D1 down");
              }
            : Reflect.get(t, k),
      }),
    } as unknown as Env;
    const ctx = { waitUntil() {}, passThroughOnException() {}, props: {} } as unknown as ExecutionContext;
    const res = (await worker.fetch(new Request(`${BASE}/sitemap.xml`) as never, broken, ctx)) as Response;
    expect(res.status).toBe(503);
    expect(res.headers.get("retry-after")).toBeTruthy();
    expect(res.headers.get("cache-control")).toMatch(/no-store/);
  });
});
