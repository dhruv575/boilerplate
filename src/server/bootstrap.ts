import catalog from "../../seed/publications.json";
import { refreshFeeds } from "./cron";
import { slugFromUrl } from "./feeds";

/**
 * Zero-config start for a fresh deploy (Deploy to Cloudflare button, or `wrangler deploy`
 * on an empty database). Nothing here needs a human:
 *
 * - authSecret(): Better Auth's signing secret. Uses the BETTER_AUTH_SECRET secret if one is
 *   set; otherwise creates a random one once and keeps it in D1 (`app_meta`).
 * - ensureLibrary(): when the `publication` table is empty, loads the bundled catalog
 *   (seed/publications.json). While there are few articles, each visit (at most once a
 *   minute, under a lock in D1) fetches the next batch of feeds in the background, inside the
 *   Free plan's per-request subrequest budget. The 6-hourly cron keeps going after that.
 *
 * Set AUTO_SEED to "0" to turn the catalog part off (tests do).
 */

/** Keep fetching on visits until the library has this many articles; then only the cron polls. */
const WARM_UNTIL = 400;
const WARM_BATCH = 30;
const WARM_EVERY_MS = 60_000;

type Overrides = { BETTER_AUTH_SECRET?: string; BETTER_AUTH_URL?: string; PUBLIC_URL?: string; AUTO_SEED?: string };
/** Optional settings. None are required; a fresh deploy sets none of them. */
export const opt = (env: Env, key: keyof Overrides) => (env as unknown as Overrides)[key] || "";

let secret: string | undefined;

export async function authSecret(env: Env): Promise<string> {
  const fromEnv = opt(env, "BETTER_AUTH_SECRET");
  if (fromEnv) return fromEnv;
  if (secret) return secret;
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  const fresh = btoa(String.fromCharCode(...bytes));
  // INSERT OR IGNORE then read: concurrent first requests all end up with the same value.
  await env.DB.prepare(`INSERT OR IGNORE INTO app_meta (key, value) VALUES ('auth_secret', ?)`).bind(fresh).run();
  const row = await env.DB.prepare(`SELECT value FROM app_meta WHERE key = 'auth_secret'`).first<{ value: string }>();
  secret = row?.value ?? fresh;
  return secret;
}

let warmDone = false;

export async function ensureLibrary(env: Env, { warm = true } = {}): Promise<void> {
  if (warmDone || opt(env, "AUTO_SEED") === "0") return;
  try {
    const counts = await env.DB.prepare(
      `SELECT (SELECT n FROM counter WHERE name = 'publications') AS pubs, (SELECT n FROM counter WHERE name = 'articles') AS arts`,
    ).first<{
      pubs: number;
      arts: number;
    }>();
    if (!counts) return;
    if (counts.pubs === 0) await loadCatalog(env.DB);
    if (counts.arts >= WARM_UNTIL) {
      warmDone = true;
      return;
    }
    if (!warm) return;
    // One warm-up at a time across all isolates: claim the slot if the last one is a minute old.
    const now = Date.now();
    const claim = await env.DB.prepare(
      `INSERT INTO app_meta (key, value) VALUES ('warm_at', ?1)
       ON CONFLICT (key) DO UPDATE SET value = ?1 WHERE CAST(value AS INTEGER) < ?2`,
    )
      .bind(String(now), now - WARM_EVERY_MS)
      .run();
    if (claim.meta.changes) await refreshFeeds(env, WARM_BATCH);
  } catch (err) {
    // Tables not migrated yet (first seconds of a deploy) or a transient D1 error: try next time.
    console.warn("ensureLibrary:", err instanceof Error ? err.message : err);
  }
}

/** Insert the bundled catalog, interleaving categories so the first batches cover every topic. */
async function loadCatalog(db: D1Database) {
  const byCategory = new Map<string, typeof catalog>();
  for (const p of catalog) byCategory.set(p.category, [...(byCategory.get(p.category) ?? []), p]);
  const lists = [...byCategory.values()];
  const ordered: typeof catalog = [];
  for (let i = 0; ordered.length < catalog.length; i++) for (const l of lists) if (l[i]) ordered.push(l[i]);

  const slugs = new Set<string>();
  const q = (v: string) => `'${v.replace(/'/g, "''")}'`;
  const rows = ordered.map((p) => {
    let slug = slugFromUrl(p.url) || "publication";
    while (slugs.has(slug)) slug = `${slug}-x`;
    slugs.add(slug);
    return `(${q(slug)}, ${q(p.name)}, ${q(p.url)}, ${q(p.category)})`;
  });
  // A few large literal statements (well under D1's 100 KB statement limit) instead of
  // a thousand round trips; values come from our own bundled JSON.
  const stmts = [];
  for (let i = 0; i < rows.length; i += 150) {
    // oxlint-disable-next-line stxcks/no-sql-interpolation -- rows are q()-quoted literals from our bundled publications.json, not user input (one statement per 150 rows, Q14).
    stmts.push(db.prepare(`INSERT OR IGNORE INTO publication (slug, name, url, category) VALUES ${rows.slice(i, i + 150).join(",")}`));
  }
  await db.batch(stmts);
  console.log(`ensureLibrary: loaded ${rows.length} publications`);
}
