import { beforeAll, describe, expect, it } from "bun:test";

import { pageLoader } from "../src/server/pages";
import { esc, jsonLd, metaFor, POST_INDEXABLE, robotsTxt, SITEMAP_PAGE, toPageMeta } from "../src/server/seo";
import { metaTags } from "../src/shared/page";
import { env } from "./harness";
import { call, seedDemo } from "./helpers";

const BASE = "https://starter.example";

let rated: number; // a published post
let unrated: number; // a draft

beforeAll(async () => {
  await seedDemo();
  rated = (await env.DB.prepare(`SELECT p.id FROM post p WHERE ${POST_INDEXABLE} LIMIT 1`).first<{ id: number }>())!.id;
  await env.DB.prepare(`INSERT INTO post (id, user_id, title, body, created_at, updated_at) VALUES (900, 'u_samuel', 'Draft', 'Short.', 1, 1)`).run();
  unrated = 900;
});

describe("robots.txt and llms.txt", () => {
  it("allows public pages and AI crawlers, blocks private paths, and points at the sitemap", async () => {
    const res = await call("/robots.txt");
    expect(res.status).toBe(200);
    const txt = await res.text();
    for (const rule of ["Disallow: /api/", "Allow: /api/posts/*/cover/", "Disallow: /search", "Disallow: /me", "Disallow: /account", "Sitemap: "])
      expect(txt).toContain(rule);
    expect(txt).toMatch(/Sitemap: https?:\/\/[^\s]+\/sitemap\.xml/);
    // AI crawlers are allowed: no bot-specific group blocks the site.
    expect(txt).not.toMatch(/User-agent: (GPTBot|ClaudeBot|Google-Extended|CCBot)/);
    expect(txt.match(/^Disallow: \/$/m)).toBeNull();
    expect(robotsTxt(BASE)).toContain(`Sitemap: ${BASE}/sitemap.xml`);
  });

  it("serves llms.txt", async () => {
    const res = await call("/llms.txt");
    expect(res.status).toBe(200);
    expect(await res.text()).toContain("/sitemap.xml");
  });
});

describe("sitemaps", () => {
  it("index lists paged family files", async () => {
    const res = await call("/sitemap.xml");
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toContain("application/xml");
    const xml = await res.text();
    expect(xml).toContain("<sitemapindex");
    expect(xml).toContain("/sitemaps/static.xml");
    expect(xml).toContain("/sitemaps/posts-1.xml");
    expect(xml).toContain("/sitemaps/users-1.xml");
  });

  it("only contains indexable posts, with lastmod", async () => {
    const xml = await (await call("/sitemaps/posts-1.xml")).text();
    expect(xml).toContain(`/p/${rated}</loc>`);
    expect(xml).not.toContain(`/p/${unrated}</loc>`);
    expect(xml).toMatch(/<lastmod>\d{4}-\d\d-\d\dT/);
    expect((xml.match(/<url>/g) ?? []).length).toBeLessThanOrEqual(SITEMAP_PAGE);
  });

  it("404s past the last page and for unknown families", async () => {
    expect((await call("/sitemaps/posts-999.xml")).status).toBe(404);
    expect((await call("/sitemaps/nope-1.xml")).status).toBe(404);
  });
});

describe("per-route metadata", () => {
  it("post: title, canonical, OG, BlogPosting + BreadcrumbList JSON-LD, indexable", async () => {
    const m = await metaFor(`/p/${rated}`, env.DB, BASE);
    expect(m.status).toBe(200);
    expect(m.index).toBe(true);
    expect(m.path).toBe(`/p/${rated}`);
    const types = (m.jsonLd as { "@type": string }[]).map((d) => d["@type"]);
    expect(types).toEqual(["BlogPosting", "BreadcrumbList"]);
  });

  it("a draft is noindex without canonical", async () => {
    const m = await metaFor(`/p/${unrated}`, env.DB, BASE);
    expect(m.index).toBe(false);
    expect(m.path).toBeNull();
  });

  it("missing entities are real 404s with noindex", async () => {
    for (const p of ["/p/999999999", "/p/abc", "/u/nobody-here", "/random/path"]) {
      const m = await metaFor(p, env.DB, BASE);
      expect(m.status, p).toBe(404);
      expect(m.index, p).toBe(false);
    }
  });

  it("private and search pages are noindex without canonical", async () => {
    for (const p of ["/search", "/me", "/new", "/account", "/account/edit", "/p/1/edit", "/u/maya/followers"]) {
      const m = await metaFor(p, env.DB, BASE);
      expect(m.index, p).toBe(false);
      expect(m.path, p).toBeNull();
    }
  });
});

describe("page loader (server half of every route loader)", () => {
  const ctx = { waitUntil() {}, passThroughOnException() {}, props: {} } as unknown as ExecutionContext;
  const load = (path: string, key: string | null, cookie = "") => {
    const request = new Request(`${BASE}${path}`, { headers: { cookie } });
    return pageLoader(env, ctx)({ request, url: new URL(request.url) }, key);
  };
  const tag = (tags: Record<string, unknown>[], k: string, v: string) => tags.find((t) => t[k] === v);

  it("returns absolute SEO and the page's API data; meta tags carry title, canonical, OG and JSON-LD", async () => {
    const { page, init } = await load(`/p/${rated}`, `/posts/${rated}`);
    expect(init.status).toBe(200);
    expect((page.data as { id: number }).id).toBe(rated);
    expect(page.seo?.canonical).toBe(`${BASE}/p/${rated}`);
    const tags = metaTags(page.seo);
    expect(tags[0]).toEqual({ title: page.seo!.title });
    expect(tag(tags, "rel", "canonical")).toMatchObject({ tagName: "link", href: `${BASE}/p/${rated}` });
    expect(tag(tags, "property", "og:type")).toMatchObject({ content: "article" });
    for (const [k, v] of [
      ["og:image", `${BASE}/og/p/${rated}.png`],
      ["og:image:width", "1200"],
      ["og:image:height", "630"],
      ["og:image:type", "image/png"],
    ])
      expect(tag(tags, "property", k)).toMatchObject({ content: v });
    expect(tag(tags, "name", "twitter:card")).toMatchObject({ content: "summary_large_image" });
    expect(tags.some((t) => "script:ld+json" in t)).toBe(true);
    expect((init.headers as Record<string, string>)["x-robots-tag"]).toBeUndefined();
    expect((init.headers as Record<string, string>)["cache-control"]).toMatch(/public/);
  });

  it("missing entities are 404 + noindex; signed-in HTML is never publicly cached", async () => {
    const { page, init } = await load("/p/999999999", "/posts/999999999");
    expect(init.status).toBe(404);
    expect((init.headers as Record<string, string>)["x-robots-tag"]).toBe("noindex, follow");
    expect(tag(metaTags(page.seo), "name", "robots")).toMatchObject({ content: "noindex, follow" });
    const signedIn = await load("/", "/feed", "better-auth.session_token=x");
    expect((signedIn.init.headers as Record<string, string>)["cache-control"]).toBe("private, no-store");
  });

  it("home and other pages use the default card", async () => {
    const { page } = await load("/", "/feed");
    expect(tag(metaTags(page.seo), "property", "og:image")).toMatchObject({ content: `${BASE}/og.jpg` });
    expect(toPageMeta({ status: 200, title: "t", description: "d", path: null, index: false }, BASE).canonical).toBeNull();
  });

  it("escapes hostile values", () => {
    expect(esc(`"><script>x</script>`)).toBe("&quot;&gt;&lt;script&gt;x&lt;/script&gt;");
    expect(jsonLd({ a: "</script><script>" })).not.toContain("</script>");
  });
});

describe("RSS", () => {
  it("sitewide and per-author feeds list published posts with full content", async () => {
    const res = await call("/rss.xml");
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toContain("application/rss+xml");
    const xml = await res.text();
    expect(xml).toContain(`<link>http://localhost/p/${rated}</link>`);
    expect(xml).not.toContain("/p/900<");
    expect(xml).toContain("<content:encoded><![CDATA[<p>");
    const maya = await (await call("/u/maya/rss.xml")).text();
    expect(maya).toContain("<title>Maya Okafor on Starter</title>");
    expect((maya.match(/<dc:creator>/g) ?? []).length).toBe((maya.match(/<dc:creator>Maya Okafor</g) ?? []).length);
    expect((await call("/u/nobody-here/rss.xml")).status).toBe(404);
  });

  it("home and author pages advertise their feed", async () => {
    const home = toPageMeta(await metaFor("/", env.DB, BASE), BASE);
    expect(metaTags(home).find((t) => t.rel === "alternate")).toMatchObject({ href: `${BASE}/rss.xml` });
    expect((await metaFor("/u/maya", env.DB, BASE)).rss).toBe("/u/maya/rss.xml");
  });
});

describe("indexing rules", () => {
  it("profiles need a post to be indexed and to appear in the sitemap", async () => {
    await env.DB.prepare(
      `INSERT INTO "user" (id, name, email, handle, createdAt, updatedAt) VALUES ('u_quiet', 'Quiet', 'quiet@example.com', 'quiet', '2026-01-01', '2026-01-01')`,
    ).run();
    expect((await metaFor("/u/quiet", env.DB, BASE)).index).toBe(false);
    expect((await metaFor("/u/maya", env.DB, BASE)).index).toBe(true);
    const xml = await (await call("/sitemaps/users-1.xml")).text();
    expect(xml).toContain("/u/maya<");
    expect(xml).not.toContain("/u/quiet<");
  });
});

describe("Open Graph cards", () => {
  it("card routes: unknown entities 404; known ones render a real 1200x630 PNG and cache it in R2", async () => {
    expect((await call("/og/p/999999.png")).status).toBe(404);
    expect((await call("/og/p/abc.png")).status).toBe(404);
    expect((await call("/og/u/nobody-here.png")).status).toBe(404);
    expect((await call(`/og/p/${rated}.jpg`)).status).toBe(404);
    const handle = (await env.DB.prepare(`SELECT handle FROM "user" WHERE handle IS NOT NULL LIMIT 1`).first<{ handle: string }>())!.handle;
    for (const path of [`/og/p/${rated}.png`, `/og/u/${handle}.png`]) {
      const res = await call(path);
      expect(res.status).toBe(200);
      expect(res.headers.get("content-type")).toBe("image/png");
      const png = new Uint8Array(await res.arrayBuffer());
      expect(Array.from(png.slice(1, 4), (b) => String.fromCharCode(b)).join("")).toBe("PNG");
      const view = new DataView(png.buffer);
      expect([view.getUint32(16), view.getUint32(20)]).toEqual([1200, 630]); // IHDR width/height
    }
  });
});
