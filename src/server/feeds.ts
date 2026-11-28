/**
 * RSS: the only way Stxcks reads Substack. We fetch a publication's official
 * `/feed`, keep metadata (title, subtitle, link, date, a short excerpt, cover URL,
 * author) and discard the body. Readers always click through to Substack.
 */

export const USER_AGENT = "StxcksBoilerplate/0.1 (+https://github.com/dhruv575/boilerplate)";
export const EXCERPT_MAX = 300;

export interface FeedItem {
  guid: string;
  title: string;
  subtitle: string | null;
  url: string;
  author: string | null;
  publishedAt: number;
  excerpt: string | null;
  coverUrl: string | null;
}

export interface ParsedFeed {
  title: string | null;
  description: string | null;
  image: string | null;
  author: string | null;
  items: FeedItem[];
}

const ENTITIES: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: " ",
  hellip: "…",
  mdash: "—",
  ndash: "–",
  rsquo: "’",
  lsquo: "‘",
  rdquo: "”",
  ldquo: "“",
};

export function decodeEntities(s: string): string {
  return s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e: string) => {
    if (e[0] === "#") {
      const code = e[1].toLowerCase() === "x" ? Number.parseInt(e.slice(2), 16) : Number.parseInt(e.slice(1), 10);
      return Number.isFinite(code) ? String.fromCodePoint(code) : m;
    }
    return ENTITIES[e.toLowerCase()] ?? m;
  });
}

function unwrap(raw: string | undefined): string | null {
  if (raw == null) return null;
  const cdata = raw.match(/^\s*<!\[CDATA\[([\s\S]*?)\]\]>\s*$/);
  const text = cdata ? cdata[1] : decodeEntities(raw);
  const out = text.trim();
  return out.length ? out : null;
}

function tag(xml: string, name: string): string | null {
  const re = new RegExp(String.raw`<${name}(?:\s[^>]*)?>([\s\S]*?)</${name}>`, "i");
  return unwrap(xml.match(re)?.[1]);
}

function attr(xml: string, name: string, attribute: string): string | null {
  const re = new RegExp(String.raw`<${name}\s[^>]*${attribute}=["']([^"']+)["'][^>]*>`, "i");
  const v = xml.match(re)?.[1];
  return v ? decodeEntities(v) : null;
}

export function stripHtml(html: string): string {
  return decodeEntities(
    html
      .replace(/<(script|style|figure|figcaption)[\s\S]*?<\/\1>/gi, " ")
      .replace(/<br\s*\/?>|<\/p>|<\/h\d>|<\/li>/gi, " ")
      .replace(/<[^>]+>/g, " "),
  )
    .replace(/\s+/g, " ")
    .trim();
}

export function clip(text: string, max = EXCERPT_MAX): string {
  if (text.length <= max) return text;
  const cut = text.slice(0, max - 1);
  const space = cut.lastIndexOf(" ");
  return `${(space > max * 0.6 ? cut.slice(0, space) : cut).replace(/[\s,.;:]+$/, "")}…`;
}

function firstImage(html: string | null): string | null {
  if (!html) return null;
  return html.match(/<img[^>]+src=["']([^"']+)["']/i)?.[1] ?? null;
}

export function parseFeed(xml: string): ParsedFeed {
  const channelHead = xml.split(/<item[\s>]/i)[0] ?? "";
  const items: FeedItem[] = [];
  for (const m of xml.matchAll(/<item[\s>]([\s\S]*?)<\/item>/gi)) {
    const block = m[1];
    const title = tag(block, "title");
    const link = tag(block, "link");
    if (!title || !link) continue;
    const description = tag(block, "description");
    const content = tag(block, "content:encoded");
    const date = Date.parse(tag(block, "pubDate") ?? tag(block, "dc:date") ?? "");
    const enclosure = attr(block, "enclosure", "url");
    const enclosureType = attr(block, "enclosure", "type");
    const media = attr(block, "media:content", "url") ?? attr(block, "media:thumbnail", "url");
    const subtitleText = description ? stripHtml(description) : "";
    // Some publications put "..." or a lone emoji in the description; that's not a subtitle.
    const subtitle = (subtitleText.match(/[\p{L}\p{N}]/gu) ?? []).length >= 4 ? clip(subtitleText, 280) : null;
    // Excerpt: prefer the subtitle; otherwise the opening of the post, clipped. Never the body.
    const excerpt = subtitle || (content ? clip(stripHtml(content)) : null);
    items.push({
      guid: tag(block, "guid") ?? link,
      title: stripHtml(title),
      subtitle,
      url: link,
      author: tag(block, "dc:creator") ?? tag(block, "author"),
      publishedAt: Number.isFinite(date) ? date : Date.now(),
      excerpt: excerpt ? clip(excerpt) : null,
      coverUrl: (enclosure && (!enclosureType || enclosureType.startsWith("image")) ? enclosure : null) ?? media ?? firstImage(content),
    });
  }
  const imageBlock = channelHead.match(/<image>([\s\S]*?)<\/image>/i)?.[1];
  return {
    title: tag(channelHead, "title"),
    description: tag(channelHead, "description"),
    image: imageBlock ? tag(imageBlock, "url") : null,
    author: tag(channelHead, "managingEditor") ?? tag(channelHead, "itunes:author") ?? items[0]?.author ?? null,
    items,
  };
}

/** Accepts "noahpinion", "noahpinion.substack.com", "https://www.astralcodexten.com/p/x" … */
export function normalizePublicationUrl(input: string): string | null {
  let raw = input.trim();
  if (!raw) return null;
  if (/^[a-z0-9-]+$/i.test(raw)) raw = `${raw}.substack.com`;
  if (!/^https?:\/\//i.test(raw)) raw = `https://${raw}`;
  try {
    const u = new URL(raw);
    if (!u.hostname.includes(".")) return null;
    if (u.hostname.endsWith(".substack.com") || u.hostname === "substack.com") {
      // substack.com/@handle profile links are not publications.
      if (u.hostname === "substack.com") return null;
    }
    return `https://${u.hostname.toLowerCase()}`;
  } catch {
    return null;
  }
}

export function slugFromUrl(url: string): string {
  const host = new URL(url).hostname.replace(/^www\./, "");
  const base = host.endsWith(".substack.com") ? host.replace(/\.substack\.com$/, "") : host.replace(/\.[a-z]+$/i, "");
  return base
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

export async function fetchFeed(url: string, timeoutMs = 10_000): Promise<ParsedFeed> {
  const res = await fetch(`${url}/feed`, {
    headers: { "user-agent": USER_AGENT, accept: "application/rss+xml, application/xml;q=0.9, */*;q=0.5" },
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!res.ok) throw new Error(`Feed ${url} responded ${res.status}`);
  const xml = await res.text();
  if (!/<rss[\s>]|<feed[\s>]/i.test(xml)) throw new Error(`Feed ${url} is not RSS`);
  return parseFeed(xml);
}

/** Upsert feed items for a publication. Returns the number of newly inserted articles. */
export async function storeItems(db: D1Database, publicationId: number, items: FeedItem[]): Promise<number> {
  if (!items.length) return 0;
  const stmt = db.prepare(
    `INSERT INTO article (publication_id, guid, title, subtitle, url, author, published_at, excerpt, cover_url)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT (guid) DO NOTHING`,
  );
  const results = await db.batch(
    items.map((i) => stmt.bind(publicationId, i.guid, i.title, i.subtitle, i.url, i.author, i.publishedAt, i.excerpt, i.coverUrl)),
  );
  return results.reduce((n, r) => n + (r.meta.changes ?? 0), 0);
}

export async function refreshPublication(db: D1Database, pub: { id: number; url: string }) {
  const feed = await fetchFeed(pub.url);
  const added = await storeItems(db, pub.id, feed.items);
  await db.prepare(`UPDATE publication SET last_polled_at = ?, image = coalesce(image, ?) WHERE id = ?`).bind(Date.now(), feed.image, pub.id).run();
  return added;
}
