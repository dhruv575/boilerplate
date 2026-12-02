/*
 * Route config (React Router framework mode). Every page is server-rendered: its route module in
 * routes/ has a `loader` (SEO + data on the server), a `clientLoader` (instant client navigation)
 * and a `meta` export. /canvas and /schema exist only in development builds.
 */
import { index, layout, type RouteConfig, route } from "@react-router/dev/routes";

declare const process: { env: Record<string, string | undefined> };
const dev = process.env.NODE_ENV !== "production";

export default [
  ...(dev
    ? [
        route("canvas", "routes/dev/canvas.tsx"),
        route("canvas/components", "routes/dev/canvas-components.tsx"),
        route("canvas/fail", "routes/dev/canvas-fail.tsx"),
        route("schema", "routes/dev/schema.tsx"),
      ]
    : []),
  layout("routes/layout.tsx", [
    index("routes/discover.tsx"),
    route("search", "routes/search.tsx"),
    route("new", "routes/new.tsx"),
    route("p/:id", "routes/post.tsx"),
    route("p/:id/edit", "routes/post-edit.tsx"),
    route("u/:handle", "routes/profile.tsx"),
    route("u/:handle/followers", "routes/followers.tsx"),
    route("u/:handle/following", "routes/following.tsx"),
    route("l/:id", "routes/collection.tsx"),
    route("me", "routes/me.tsx"),
    route("account", "routes/account.tsx"),
    route("account/edit", "routes/account-edit.tsx"),
    route("account/settings", "routes/account-settings.tsx"),
    route("*", "routes/not-found.tsx"),
  ]),
] satisfies RouteConfig;
