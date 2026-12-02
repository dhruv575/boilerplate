/**
 * The example background job: recompute `post.trending` every hour (wrangler.jsonc `triggers`).
 *
 * Score = sum over ratings from the last 7 days of (stars - 2.5) weighted by recency
 * (half-life one day), so fresh good ratings rise and old ones fade. Posts that drop out of the
 * window go back to 0. Two statements, whatever the size of the table.
 */
export const WINDOW_MS = 7 * 24 * 60 * 60 * 1000;
const HALF_LIFE_MS = 24 * 60 * 60 * 1000;

export async function recomputeTrending(env: Env, now = Date.now()) {
  const since = now - WINDOW_MS;
  const [, scored] = await env.DB.batch([
    env.DB.prepare(`UPDATE post SET trending = 0 WHERE trending != 0`),
    env.DB.prepare(
      `UPDATE post SET trending = t.score
       FROM (SELECT post_id, sum((stars - 2.5) * pow(0.5, (?1 - created_at) * 1.0 / ?2)) + 0.001 * count(*) AS score
             FROM rating WHERE created_at >= ?3 GROUP BY post_id) t
       WHERE t.post_id = post.id AND t.score > 0`,
    ).bind(now, HALF_LIFE_MS, since),
  ]);
  await env.DB.prepare(`INSERT INTO app_meta (key, value) VALUES ('trending_at', ?1) ON CONFLICT (key) DO UPDATE SET value = ?1`).bind(String(now)).run();
  const n = scored?.meta.changes ?? 0;
  console.log(`recomputeTrending: ${n} posts scored`);
  return { scored: n };
}
