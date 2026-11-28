import { app } from "./app";
import { ensureLibrary } from "./bootstrap";
import { refreshFeeds } from "./cron";
import { seo } from "./seo";

export default {
  // /api/* is the JSON API; everything else routed to the Worker (see wrangler.jsonc
  // run_worker_first) is HTML with server-injected SEO tags, robots.txt or sitemaps.
  fetch(req, env, ctx) {
    // Fresh deploy: load the catalog and fetch feeds in the background (no-op once warm).
    // Skips image and card routes, which spend their own subrequest budget.
    const url = new URL(req.url);
    // www.example.com -> example.com (when both are custom domains; see docs/ARCHITECTURE.md › Custom domain).
    if (url.hostname.startsWith("www.")) {
      url.hostname = url.hostname.slice(4);
      return Response.redirect(url.toString(), 301);
    }
    const path = url.pathname;
    if (!path.startsWith("/og/") && !path.startsWith("/api/img/")) ctx.waitUntil(ensureLibrary(env));
    return path.startsWith("/api/") ? app.fetch(req, env, ctx) : seo.fetch(req, env, ctx);
  },
  async scheduled(_controller, env, ctx) {
    ctx.waitUntil(ensureLibrary(env, { warm: false }).then(() => refreshFeeds(env)));
  },
} satisfies ExportedHandler<Env>;
