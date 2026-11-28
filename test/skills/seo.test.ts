/**
 * SEO coverage (seo skill S1-S18): every public route's first HTML response carries the head tags
 * crawlers and unfurlers need, without JS. Test titles start with the checklist id.
 */
import { beforeAll, describe, expect, it } from "bun:test";

import { ARTICLE_INDEXABLE, PUB_INDEXABLE, USER_INDEXABLE } from "../../src/server/seo";
import { env } from "../harness";
import { BASE, call, seedDemo } from "../helpers";

type Page = { path: string; res: Response; html: string };
const pages: Page[] = [];
const meta = (html: string, attr: string, key: string) =>
  html.match(new RegExp(`<meta[^>]*${attr}="${key}"[^>]*content="([^"]*)"`))?.[1] ??
  html.match(new RegExp(`<meta[^>]*content="([^"]*)"[^>]*${attr}="${key}"`))?.[1];
const canonical = (html: string) => html.match(/<link[^>]*rel="canonical"[^>]*href="([^"]+)"/)?.[1];
const jsonLds = (html: string) => [...html.matchAll(/<script type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g)].map((m) => JSON.parse(m[1]!));
const types = (html: string) => jsonLds(html).flatMap((d) => (Array.isArray(d["@graph"]) ? d["@graph"] : [d]).map((x: { "@type": string }) => x["@type"]));

beforeAll(async () => {
  await seedDemo();
  const one = async <T>(sql: string) => (await env.DB.prepare(sql).first<T>())!;
  const a = await one<{ id: number }>(`SELECT a.id FROM article a WHERE ${ARTICLE_INDEXABLE} LIMIT 1`);
  const p = await one<{ slug: string; category: string }>(`SELECT p.slug, p.category FROM publication p WHERE ${PUB_INDEXABLE} LIMIT 1`);
  const u = await one<{ handle: string }>(`SELECT u.handle FROM "user" u WHERE ${USER_INDEXABLE} LIMIT 1`);
  for (const path of ["/", `/a/${a.id}`, `/p/${p.slug}`, `/c/${encodeURIComponent(p.category)}`, `/u/${u.handle}`]) {
    const res = await call(path);
    pages.push({ path, res, html: await res.text() });
  }
});

describe("seo coverage of public routes", () => {
  it("S1 every public route has title, description, robots and canonical in the first HTML", () => {
    for (const { path, res, html } of pages) {
      expect(res.status, path).toBe(200);
      expect(html.match(/<title[^>]*>([^<]+)<\/title>/)?.[1], `${path} title`).toBeTruthy();
      expect(meta(html, "name", "description"), `${path} description`).toBeTruthy();
      expect(meta(html, "name", "robots") ?? "index", `${path} robots`).not.toMatch(/noindex/);
      expect(canonical(html), `${path} canonical`).toBeTruthy();
    }
  });

  it("S2 titles and descriptions are unique, data-driven and length-bounded", () => {
    const titles = pages.map((p) => p.html.match(/<title[^>]*>([^<]+)<\/title>/)![1]);
    expect(new Set(titles).size).toBe(titles.length);
    for (const { path, html } of pages) {
      const d = meta(html, "name", "description")!;
      expect(d.length, `${path} description length`).toBeGreaterThanOrEqual(20);
      expect(d.length, `${path} description length`).toBeLessThanOrEqual(160);
      expect(html.match(/<title[^>]*>([^<]+)<\/title>/)![1], path).toMatch(path === "/" ? /^Stxcks/ : /\| Stxcks$/);
    }
  });

  it("S3 one h1 and real text in the server body", () => {
    for (const { path, html } of pages) {
      const root = html.slice(html.indexOf('<div id="root"'));
      expect((root.match(/<h1[\s>]/g) ?? []).length, `${path} h1 count`).toBe(1);
      expect(root.replace(/<[^>]+>/g, " ").trim().length, path).toBeGreaterThan(20);
    }
  });

  it("S6 canonical is absolute from the request origin and equals og:url", () => {
    for (const { path, html } of pages) {
      expect(canonical(html), path).toBe(`${BASE}${path === "/" ? "/" : path}`.replace(/\/$/, path === "/" ? "/" : ""));
      expect(meta(html, "property", "og:url"), path).toBe(canonical(html));
    }
  });

  it("S15 JSON-LD parses and uses the type that matches the page", () => {
    const want: Record<string, string[]> = {
      "/": ["WebSite"],
      "/a/": ["Article", "BreadcrumbList"],
      "/p/": ["CollectionPage"],
      "/c/": ["CollectionPage"],
      "/u/": ["ProfilePage"],
    };
    for (const { path, html } of pages) {
      const key = path === "/" ? "/" : path.slice(0, 3);
      const got = types(html);
      for (const t of want[key]!) expect(got, `${path} JSON-LD`).toContain(t);
    }
  });

  it("S16 og:image is absolute with size and alt; large summary cards", () => {
    for (const { path, html } of pages) {
      const img = meta(html, "property", "og:image");
      expect(img, `${path} og:image`).toMatch(/^https?:\/\//);
      expect(img!, path).not.toMatch(/\.svg|favicon/);
      expect(meta(html, "property", "og:image:width"), path).toBe("1200");
      expect(meta(html, "property", "og:image:height"), path).toBe("630");
      expect(meta(html, "property", "og:image:alt") ?? meta(html, "name", "twitter:image:alt"), `${path} alt`).toBeTruthy();
      expect(meta(html, "name", "twitter:card"), path).toBe("summary_large_image");
    }
  });

  it("S17 server HTML is anonymous and publicly cacheable; no emails anywhere", () => {
    for (const { path, res, html } of pages) {
      expect(res.headers.get("cache-control") ?? "", path).toMatch(/public/);
      expect(html, path).not.toMatch(/[\w.+-]+@[\w-]+\.(local|com|example)/);
    }
  });

  it("S18 server bodies link internally with real <a href>", () => {
    for (const { path, html } of pages) {
      const root = html.slice(html.indexOf('<div id="root"'));
      expect(root, path).toMatch(/<a href="\/(a|p|c|u)\//);
    }
  });

  it("S10 private pages are noindex in meta, header and robots.txt", async () => {
    const robots = await (await call("/robots.txt")).text();
    for (const path of ["/search", "/me", "/following", "/account"]) {
      const res = await call(path);
      const html = await res.text();
      expect(meta(html, "name", "robots"), path).toMatch(/noindex/);
      expect(res.headers.get("x-robots-tag") ?? "", path).toMatch(/noindex/);
      expect(canonical(html), path).toBeUndefined();
      expect(robots, path).toContain(`Disallow: ${path}`);
    }
  });

  it("S14 llms.txt and S13 robots.txt answer with absolute sitemap links", async () => {
    const llms = await call("/llms.txt");
    expect(llms.status).toBe(200);
    expect(await llms.text()).toMatch(/sitemap/i);
    expect(await (await call("/robots.txt")).text()).toMatch(/^Sitemap: https?:\/\//m);
  });
});

describe("seo rules beyond the head tags", () => {
  it("S7 category names match case-insensitively and canonicalize to the CATEGORIES spelling", async () => {
    const p = pages.find((x) => x.path.startsWith("/c/"))!;
    const lower = await call(p.path.toLowerCase());
    expect(lower.status).toBe(200);
    expect(canonical(await lower.text())).toBe(canonical(p.html));
  });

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
