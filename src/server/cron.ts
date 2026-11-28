import { refreshPublication } from "./feeds";

/**
 * Re-poll the stalest publications. Each poll is one subrequest; the limit keeps a
 * run inside the Workers Free plan's 50-subrequest budget. On the Paid plan raise it
 * (or run the cron more often) to cover a larger catalog every 6 hours.
 */
export const REFRESH_LIMIT = 45;
const CONCURRENCY = 6;

export async function refreshFeeds(env: Env, limit = REFRESH_LIMIT) {
  const { results } = await env.DB.prepare(`SELECT id, url FROM publication ORDER BY last_polled_at ASC LIMIT ?`)
    .bind(limit)
    .all<{ id: number; url: string }>();

  let added = 0;
  let failed = 0;
  const queue = [...results];
  await Promise.all(
    Array.from({ length: CONCURRENCY }, async () => {
      for (let pub = queue.shift(); pub; pub = queue.shift()) {
        try {
          added += await refreshPublication(env.DB, pub);
        } catch (err) {
          failed++;
          // Mark as polled anyway so one dead feed doesn't block the queue.
          // oxlint-disable-next-line stxcks/no-query-in-loop -- failure path only, inside the bounded 45-feed run (optimizing-queries Q21).
          await env.DB.prepare(`UPDATE publication SET last_polled_at = ? WHERE id = ?`).bind(Date.now(), pub.id).run();
          console.warn(`refresh failed for ${pub.url}:`, err instanceof Error ? err.message : err);
        }
      }
    }),
  );
  console.log(`refreshFeeds: polled ${results.length}, added ${added}, failed ${failed}`);
  return { polled: results.length, added, failed };
}
