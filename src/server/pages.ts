/*
 * The server half of every page loader (src/client/lib/page.ts pageContext): SEO from D1
 * (seo.ts metaFor) plus the page's API response, fetched in-process from the Hono app with the
 * visitor's cookie, so the first HTML is the real page. One Worker, no extra network hop.
 */
import type { PageData, PageLoader } from "../shared/page";
import { app } from "./app";
import { metaFor, origin, toPageMeta } from "./seo";

const SESSION = /(^|;\s*)(__Secure-)?better-auth\.session_token=/;

export function pageLoader(env: Env, ctx: ExecutionContext): PageLoader {
  return async ({ request, url }, key) => {
    const base = origin({ env, req: { url: request.url } });
    const signedIn = SESSION.test(request.headers.get("cookie") ?? "");
    const headers: Record<string, string> = {
      // Signed-in HTML carries personal data (your drafts, likes, follows): never cache it in shared caches.
      "cache-control": signedIn ? "private, no-store" : "public, max-age=0, must-revalidate",
      vary: "cookie",
    };
    // Dev-only design canvas frames answer /api/* from fixtures in the browser; skip server data.
    if (url.searchParams.has("fixture") && (env as unknown as { DEV_MODE?: string }).DEV_MODE)
      return { page: { seo: null, key: null } satisfies PageData, init: { headers } };

    const layout = key === "/session"; // the layout route: session only, no SEO of its own
    const [meta, res] = await Promise.all([
      layout ? null : metaFor(url.pathname, env.DB, base),
      key ? app.fetch(new Request(`${base}/api${key}`, { headers: { cookie: request.headers.get("cookie") ?? "" } }), env, ctx) : null,
    ]);
    const data = res?.ok ? await res.json() : undefined;
    let status: number = meta?.status ?? 200;
    if (res && !res.ok && res.status === 404) status = 404;
    if (meta && !meta.index) headers["x-robots-tag"] = "noindex, follow";
    const page: PageData = { seo: meta ? toPageMeta(meta, base) : null, key, data };
    return { page, init: { status, headers } };
  };
}
