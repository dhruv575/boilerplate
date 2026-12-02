import { createRequestHandler, RouterContextProvider } from "react-router";

import { pageContext } from "../shared/page";
import { app } from "./app";
import { publishScheduled } from "./cron";
import { pageLoader } from "./pages";
import { seo } from "./seo";

/** React Router (framework mode) renders every page on the server; see src/client/routes.ts. */
const render = createRequestHandler(
  // @ts-expect-error virtual module provided by @react-router/dev's Vite plugin at build time
  () => import("virtual:react-router/server-build"),
  (import.meta as unknown as { env?: { MODE?: string } }).env?.MODE ?? "production",
);

/** Non-page routes the Hono SEO app answers: robots, sitemaps, llms.txt, share cards. */
const SEO_PATHS = /^\/(robots\.txt|llms\.txt|sitemap\.xml|rss\.xml|sitemaps\/|og\/|u\/[^/]+\/rss\.xml$)/;

export default {
  // Static assets are served before the Worker runs. Then: /api/* is the Hono JSON API, the
  // SEO files and share cards are Hono too, and every other path is a React Router page.
  fetch(req, env, ctx) {
    const url = new URL(req.url);
    // www.example.com -> example.com (when both are custom domains; see docs/ARCHITECTURE.md › Custom domain).
    if (url.hostname.startsWith("www.")) {
      url.hostname = url.hostname.slice(4);
      return Response.redirect(url.toString(), 301);
    }
    // A missing hashed chunk (version skew after a deploy) is a plain 404, never a page.
    if (url.pathname.startsWith("/assets/")) return new Response("Not found", { status: 404, headers: { "cache-control": "no-store" } });
    if (url.pathname.startsWith("/api/")) return app.fetch(req, env, ctx);
    if (SEO_PATHS.test(url.pathname)) return seo.fetch(req, env, ctx);
    const context = new RouterContextProvider();
    context.set(pageContext, pageLoader(env, ctx));
    return render(req, context);
  },
  async scheduled(_controller, env, ctx) {
    ctx.waitUntil(publishScheduled(env));
  },
} satisfies ExportedHandler<Env>;
