/**
 * SEO coverage (seo skill S1-S18) on the real server-rendered HTML (React Router SSR on the
 * Worker): every public route's first HTML response carries the head tags crawlers and
 * unfurlers need, and a real body, without JS. Test titles start with the checklist id.
 */
import { expect, test } from "@playwright/test";

import { ORIGIN } from "../helpers";

type Page = { path: string; status: number; headers: Record<string, string>; html: string };
const pages: Page[] = [];
const meta = (html: string, attr: string, key: string) =>
  html.match(new RegExp(`<meta[^>]*${attr}="${key}"[^>]*content="([^"]*)"`))?.[1] ??
  html.match(new RegExp(`<meta[^>]*content="([^"]*)"[^>]*${attr}="${key}"`))?.[1];
const canonical = (html: string) => html.match(/<link[^>]*rel="canonical"[^>]*href="([^"]+)"/)?.[1];
const title = (html: string) => html.match(/<title>([^<]+)<\/title>/)?.[1];
const jsonLds = (html: string) => [...html.matchAll(/<script type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g)].map((m) => JSON.parse(m[1]!));
const types = (html: string) => jsonLds(html).flatMap((d) => (Array.isArray(d["@graph"]) ? d["@graph"] : [d]).map((x: { "@type": string }) => x["@type"]));
const body = (html: string) => html.slice(html.indexOf("<body"));

// One project is enough: the HTML doesn't depend on the viewport.
// oxlint-disable-next-line no-empty-pattern -- Playwright requires an object pattern for the fixtures argument.
test.beforeEach(({}, info) => test.skip(info.project.name !== "desktop", "desktop only"));

test.beforeAll(async ({ request }) => {
  const feed = await (await request.get("/api/feed")).json();
  const post = feed.trending[0].id as number;
  for (const path of ["/", `/p/${post}`, "/l/3", "/u/maya"]) {
    const res = await request.get(path, { headers: { accept: "text/html" } });
    pages.push({ path, status: res.status(), headers: res.headers(), html: await res.text() });
  }
});

test("S1 every public route has title, description, robots and canonical in the first HTML", () => {
  for (const { path, status, html } of pages) {
    expect(status, path).toBe(200);
    expect(title(html), `${path} title`).toBeTruthy();
    expect(meta(html, "name", "description"), `${path} description`).toBeTruthy();
    expect(meta(html, "name", "robots") ?? "index", `${path} robots`).not.toMatch(/noindex/);
    expect(canonical(html), `${path} canonical`).toBeTruthy();
  }
});

test("S2 titles and descriptions are unique, data-driven and length-bounded", () => {
  const titles = pages.map((p) => title(p.html));
  expect(new Set(titles).size).toBe(titles.length);
  for (const { path, html } of pages) {
    const d = meta(html, "name", "description")!;
    expect(d.length, `${path} description length`).toBeGreaterThanOrEqual(20);
    expect(d.length, `${path} description length`).toBeLessThanOrEqual(160);
    expect(title(html), path).toMatch(path === "/" ? /^Starter/ : /\| Starter$/);
    expect((html.match(/<title>/g) ?? []).length, `${path} one title`).toBe(1);
  }
});

test("S3 one h1 and the real page rendered on the server", () => {
  for (const { path, html } of pages) {
    expect((body(html).match(/<h1[\s>]/g) ?? []).length, `${path} h1 count`).toBe(1);
    expect(
      body(html)
        .replace(/<script[\s\S]*?<\/script>/g, "")
        .replace(/<[^>]+>/g, " ")
        .trim().length,
      path,
    ).toBeGreaterThan(200);
  }
});

test("S6 canonical is absolute from the request origin and equals og:url", () => {
  for (const { path, html } of pages) {
    expect(canonical(html), path).toBe(`${ORIGIN}${path}`);
    expect(meta(html, "property", "og:url"), path).toBe(canonical(html));
  }
});

test("S15 JSON-LD parses and uses the type that matches the page", () => {
  const want: Record<string, string[]> = { "/": ["WebSite"], "/p/": ["Article", "BreadcrumbList"], "/l/": ["CollectionPage"], "/u/": ["ProfilePage"] };
  for (const { path, html } of pages) {
    const got = types(html);
    for (const t of want[path === "/" ? "/" : path.slice(0, 3)]!) expect(got, `${path} JSON-LD`).toContain(t);
  }
});

test("S16 og:image is absolute with size and alt; large summary cards", () => {
  for (const { path, html } of pages) {
    const img = meta(html, "property", "og:image");
    expect(img, `${path} og:image`).toMatch(/^https?:\/\//);
    expect(img!, path).not.toMatch(/\.svg|favicon/);
    expect(meta(html, "property", "og:image:width"), path).toBe("1200");
    expect(meta(html, "property", "og:image:height"), path).toBe("630");
    expect(meta(html, "property", "og:image:alt") ?? meta(html, "name", "twitter:image:alt"), `${path} alt`).toBeTruthy();
    expect(meta(html, "name", "twitter:card"), path).toBe("summary_large_image");
  }
  for (const p of pages.filter((x) => /^\/(p|u)\//.test(x.path))) expect(meta(p.html, "property", "og:image"), p.path).toMatch(/\/og\/(p|u)\/[^/]+\.png$/);
});

test("S17 signed-out HTML is publicly cacheable and has no emails", () => {
  for (const { path, headers, html } of pages) {
    expect(headers["cache-control"] ?? "", path).toMatch(/public/);
    expect(html, path).not.toMatch(/[\w.+-]+@[\w-]+\.(local|com|example)/);
  }
});

test("S18 server bodies link internally with real <a href>", () => {
  for (const { path, html } of pages) expect(body(html), path).toMatch(/<a [^>]*href="\/(p|l|u)\//);
});

test("S10 private pages are noindex in meta, header and robots.txt; unknown pages are 404", async ({ request }) => {
  const robots = await (await request.get("/robots.txt")).text();
  for (const path of ["/search", "/me", "/new", "/account"]) {
    const res = await request.get(path, { headers: { accept: "text/html" } });
    const html = await res.text();
    expect(meta(html, "name", "robots"), path).toMatch(/noindex/);
    expect(res.headers()["x-robots-tag"] ?? "", path).toMatch(/noindex/);
    expect(canonical(html), path).toBeUndefined();
    expect(robots, path).toContain(`Disallow: ${path}`);
  }
  for (const path of ["/p/999999", "/u/nobody-here", "/nope/at/all", "/canvas", "/schema"]) expect((await request.get(path)).status(), path).toBe(404);
});
