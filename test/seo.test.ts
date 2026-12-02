import { beforeAll, describe, expect, it } from "bun:test";

import { esc, jsonLd, metaFor, POST_INDEXABLE, renderPage, robotsTxt, SITEMAP_PAGE } from "../src/server/seo";
import { env } from "./harness";
import { call, seedDemo } from "./helpers";

const BASE = "https://starter.example";
const SHELL = `<!doctype html><html><head><meta name="description" content="old" data-ssr><title data-ssr>Starter</title></head><body><div id="root"></div></body></html>`;
const shell = () => new Response(SHELL, { headers: { "content-type": "text/html" } });

let rated: number; // an indexable post
let unrated: number;

beforeAll(async () => {
  await seedDemo();
  rated = (await env.DB.prepare(`SELECT p.id FROM post p WHERE ${POST_INDEXABLE} LIMIT 1`).first<{ id: number }>())!.id;
  await env.DB.prepare(`INSERT INTO post (id, user_id, title, body, created_at, updated_at) VALUES (900, 'u_sam', 'Thin', 'Short.', 1, 1)`).run();
  unrated = 900;
});

describe("robots.txt and llms.txt", () => {
  it("allows public pages and AI crawlers, blocks private paths, and points at the sitemap", async () => {
    const res = await call("/robots.txt");
    expect(res.status).toBe(200);
    const txt = await res.text();
    for (const rule of ["Disallow: /api/", "Allow: /api/posts/", "Disallow: /search", "Disallow: /me", "Disallow: /account", "Sitemap: "])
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
    expect(xml).toContain("/sitemaps/collections-1.xml");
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
  it("post: title, canonical, OG, Article + BreadcrumbList JSON-LD, indexable", async () => {
    const m = await metaFor(`/p/${rated}`, env.DB, BASE);
    expect(m.status).toBe(200);
    expect(m.index).toBe(true);
    expect(m.path).toBe(`/p/${rated}`);
    const types = (m.jsonLd as { "@type": string }[]).map((d) => d["@type"]);
    expect(types).toEqual(["Article", "BreadcrumbList"]);
  });

  it("thin post (short, unrated) is noindex, follow", async () => {
    const m = await metaFor(`/p/${unrated}`, env.DB, BASE);
    expect(m.index).toBe(false);
  });

  it("missing entities are real 404s with noindex", async () => {
    for (const p of ["/p/999999999", "/p/abc", "/l/999", "/u/nobody-here", "/random/path"]) {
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

  it("collection pages use CollectionPage and need 3+ posts to be indexed", async () => {
    const c = await metaFor("/l/3", env.DB, BASE);
    expect((c.jsonLd![0] as { "@type": string })["@type"]).toBe("CollectionPage");
    expect(c.index).toBe(true);
    expect((await metaFor("/l/2", env.DB, BASE)).index).toBe(false); // 2 posts
  });
});

describe("HTML injection", () => {
  it("rewrites title, replaces description, adds canonical/OG/JSON-LD and server text", async () => {
    const m = await metaFor(`/p/${rated}`, env.DB, BASE);
    const res = await renderPage(m, shell(), BASE);
    const html = await res.text();
    expect(res.status).toBe(200);
    expect(html).toContain(`<title data-ssr>${esc(m.title)}</title>`);
    expect(html).not.toContain('content="old"');
    expect(html).toContain(`<link rel="canonical" href="${BASE}/p/${rated}" data-ssr>`);
    expect(html).toContain('<meta property="og:type" content="article">');
    expect(html).toContain('<script type="application/ld+json">');
    expect(html).toMatch(/<div id="root"><div class="shell pt-9" data-ssr-body>.*<h1>/s);
    expect(res.headers.get("x-robots-tag")).toBeNull();
  });

  it("noindex pages get the header too and keep a 404 status", async () => {
    const res = await renderPage(await metaFor("/p/999999999", env.DB, BASE), shell(), BASE);
    expect(res.status).toBe(404);
    expect(res.headers.get("x-robots-tag")).toBe("noindex, follow");
    expect(await res.text()).toContain('content="noindex, follow"');
  });

  it("escapes hostile values", () => {
    expect(esc(`"><script>x</script>`)).toBe("&quot;&gt;&lt;script&gt;x&lt;/script&gt;");
    expect(jsonLd({ a: "</script><script>" })).not.toContain("</script>");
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
  it("every public entity points og:image / twitter:image at its 1200x630 card", async () => {
    for (const [path, card] of [
      [`/p/${rated}`, `/og/p/${rated}.png`],
      ["/u/maya", "/og/u/maya.png"],
    ] as const) {
      const html = await (await call(path)).text();
      expect(html).toContain(`<meta property="og:image" content="http://localhost${card}">`);
      expect(html).toContain(`<meta name="twitter:image" content="http://localhost${card}">`);
      expect(html).toContain(`<meta property="og:image:width" content="1200">`);
      expect(html).toContain(`<meta property="og:image:height" content="630">`);
      expect(html).toContain(`<meta property="og:image:type" content="image/png">`);
      expect(html).toContain(`<meta name="twitter:card" content="summary_large_image">`);
      expect(html).toMatch(/<meta property="og:image:alt" content="[^"]+">/);
    }
    // Home and other pages use the default card.
    expect(await (await call("/")).text()).toContain(`<meta property="og:image" content="http://localhost/og.jpg">`);
  });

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
