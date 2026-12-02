/*
 * What every page route's loader returns (src/server/pages.ts builds it on the server; the
 * client builds the same shape without SEO on client-side navigations), and the conversion of
 * its SEO block into React Router `meta` descriptors. Pure: runs on the server and the client.
 */
import { createContext } from "react-router";

/** Rename in CUSTOMIZE.md phase 3. */
export const SITE = "Starter";
export const TAGLINE = "A simple place to write";
export const DEFAULT_DESCRIPTION = "Write and publish long-form posts, follow the writers you like, and read without the noise.";

export interface PageMeta {
  status: 200 | 404;
  title: string;
  description: string;
  /** Absolute canonical URL; null = no canonical (noindex pages). */
  canonical: string | null;
  index: boolean;
  type?: "website" | "article" | "profile";
  /** Absolute image URL (a 1200x630 card unless `imageSize` is false). */
  image: string;
  imageAlt?: string;
  /** The image is one of our 1200x630 PNG cards (or the default /og.jpg). */
  card?: "png" | "jpg";
  publishedAt?: number;
  jsonLd?: unknown[];
  /** Absolute URL of the page's RSS feed (sitewide on Home, the author's on their page). */
  rss?: string;
}

export interface PageData {
  /** null on client-side navigations: <Seo> in the page owns the head then. */
  seo: PageMeta | null;
  /** The API path whose response is `data` (a TanStack Query key), or null. */
  key: string | null;
  data?: unknown;
}

export type MetaDescriptor = Record<string, unknown>;

/** PageMeta -> React Router meta descriptors (title, description, robots, canonical, OG, Twitter, JSON-LD). */
export function metaTags(m: PageMeta | null | undefined): MetaDescriptor[] {
  if (!m) return [];
  const t: MetaDescriptor[] = [
    { title: m.title },
    { name: "description", content: m.description },
    { name: "robots", content: m.index ? "index, follow, max-image-preview:large, max-snippet:-1" : "noindex, follow" },
  ];
  if (m.canonical) t.push({ tagName: "link", rel: "canonical", href: m.canonical });
  if (m.rss) t.push({ tagName: "link", rel: "alternate", type: "application/rss+xml", title: m.title, href: m.rss });
  t.push(
    { property: "og:site_name", content: SITE },
    { property: "og:type", content: m.type ?? "website" },
    { property: "og:title", content: m.title },
    { property: "og:description", content: m.description },
    { property: "og:image", content: m.image },
    { property: "og:image:alt", content: m.imageAlt ?? m.title },
    { name: "twitter:card", content: "summary_large_image" },
  );
  if (m.card) t.push({ property: "og:image:width", content: "1200" }, { property: "og:image:height", content: "630" });
  if (m.card === "png") t.push({ property: "og:image:type", content: "image/png" });
  t.push({ name: "twitter:image", content: m.image }, { name: "twitter:image:alt", content: m.imageAlt ?? m.title });
  if (m.canonical) t.push({ property: "og:url", content: m.canonical });
  if (m.publishedAt) t.push({ property: "article:published_time", content: new Date(m.publishedAt).toISOString() });
  for (const d of m.jsonLd ?? []) t.push({ "script:ld+json": d });
  return t;
}

export type PageLoader = (args: { request: Request; url: URL }, key: string | null) => Promise<{ page: PageData; init: ResponseInit }>;

/** Set by the Worker for every document request (src/server/index.ts, src/server/pages.ts). */
export const pageContext = createContext<PageLoader>();
