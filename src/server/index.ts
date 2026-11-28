import { app } from "./app";
import { refreshFeeds } from "./cron";
import { seo } from "./seo";

export default {
  // /api/* is the JSON API; everything else routed to the Worker (see wrangler.jsonc
  // run_worker_first) is HTML with server-injected SEO tags, robots.txt or sitemaps.
  fetch(req, env, ctx) {
    return new URL(req.url).pathname.startsWith("/api/") ? app.fetch(req, env, ctx) : seo.fetch(req, env, ctx);
  },
  async scheduled(_controller, env, ctx) {
    ctx.waitUntil(refreshFeeds(env));
  },
} satisfies ExportedHandler<Env>;
