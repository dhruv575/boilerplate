/**
 * The background job (wrangler.jsonc `triggers`, every 10 minutes): publish scheduled posts
 * whose time has come. One statement whatever the size of the table (index
 * post_status_published_idx), idempotent, and safe to run twice.
 */
export async function publishScheduled(env: Env, now = Date.now()) {
  const res = await env.DB.prepare(`UPDATE post SET status = 'published', updated_at = ?1 WHERE status = 'scheduled' AND published_at <= ?1`).bind(now).run();
  await env.DB.prepare(`INSERT INTO app_meta (key, value) VALUES ('cron_at', ?1) ON CONFLICT (key) DO UPDATE SET value = ?1`).bind(String(now)).run();
  const n = res.meta.changes ?? 0;
  console.log(`publishScheduled: ${n} posts published`);
  return { published: n };
}
