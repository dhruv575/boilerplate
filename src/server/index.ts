import { app } from "./app";
import { recomputeTrending } from "./cron";
import { seo } from "./seo";

export default {
  // /api/* is the JSON API; everything else routed to the Worker (see wrangler.jsonc
  // run_worker_first) is HTML with server-injected SEO tags, robots.txt, sitemaps or share cards.
  fetch(req, env, ctx) {
    const url = new URL(req.url);
    // www.example.com -> example.com (when both are custom domains; see docs/ARCHITECTURE.md › Custom domain).
    if (url.hostname.startsWith("www.")) {
      url.hostname = url.hostname.slice(4);
      return Response.redirect(url.toString(), 301);
    }
    return url.pathname.startsWith("/api/") ? app.fetch(req, env, ctx) : seo.fetch(req, env, ctx);
  },
  async scheduled(_controller, env, ctx) {
    ctx.waitUntil(recomputeTrending(env));
  },
} satisfies ExportedHandler<Env>;
