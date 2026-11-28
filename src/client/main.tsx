import "./styles/app.css";
import { QueryClientProvider } from "@tanstack/react-query";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { createBrowserRouter, RouterProvider } from "react-router";

import { Layout } from "./components/Layout";
import { RouteError } from "./components/RouteError";
import { prefetch, queryClient } from "./lib/api";
import { applyTheme } from "./lib/theme";
import { recoverChunk, reloadOnce } from "./lib/version-skew";
// Search is in the main bundle: tapping search must mount its input in the same frame,
// or keystrokes land in the focus proxy while a chunk downloads (see mobile-web M1).
import { Search } from "./pages/Search";

applyTheme();
// Dev only: the design canvas (/canvas) and its fixture mode. The branch and the import are
// removed from production builds (e2e/canvas-prod.spec.ts checks the bundle).
const canvasRoutes = import.meta.env.DEV ? (await import("./canvas/boot")).bootCanvas() : [];
// The Worker injected per-route head tags for crawlers; <Seo> owns them from here on.
for (const el of document.querySelectorAll("[data-ssr]")) el.remove();

/*
 * Route-level code splitting: each page is its own chunk (react-router `lazy`).
 * Layout (header, tab bar) stays in the main bundle so chrome renders immediately.
 * Hovering a link preloads the destination chunk and data (components/articles.tsx).
 */
// Preload failures (modulepreload of a deleted chunk) take the same one-time reload path.
window.addEventListener("vite:preloadError", (e) => {
  if (reloadOnce()) e.preventDefault();
});

const page =
  <K extends string>(load: () => Promise<Record<K, React.ComponentType>>, name: K) =>
  async () => ({ Component: (await load().catch(recoverChunk<Record<K, React.ComponentType>>))[name] });

/** Start the page's data request alongside its chunk download; never blocks navigation. */
const warm =
  (key: (p: Record<string, string | undefined>) => string) =>
  ({ params }: { params: Record<string, string | undefined> }) => {
    prefetch(key(params));
    return null;
  };

/** The article hero (LCP) URL is known from the route, so fetch it in parallel with data. */
function preloadHero(id: string | undefined) {
  if (!id || !/^\d+$/.test(id) || document.querySelector(`link[data-hero="${id}"]`)) return;
  // Same srcset/sizes as the hero <img> in pages/Article.tsx, so the preload is reused.
  const link = Object.assign(document.createElement("link"), {
    rel: "preload",
    as: "image",
    imageSrcset: [160, 320, 640, 960, 1456].map((w) => `/api/img/${id}?w=${w} ${w}w`).join(", "),
    imageSizes: "(max-width: 767px) calc(100vw - 40px), 760px",
  });
  link.setAttribute("fetchpriority", "high");
  link.dataset.hero = id;
  document.head.append(link);
}

const router = createBrowserRouter([
  ...canvasRoutes,
  {
    element: <Layout />,
    HydrateFallback: () => null,
    // Never the raw "Unexpected Application Error!": chunk failures reload once, then explain.
    ErrorBoundary: RouteError,
    children: [
      { path: "/", loader: warm(() => "/discover"), lazy: page(() => import("./pages/Discover"), "Discover") },
      { path: "/search", Component: Search },
      {
        path: "/a/:id",
        loader: warm((p) => {
          preloadHero(p.id);
          return `/articles/${p.id}`;
        }),
        lazy: page(() => import("./pages/Article"), "Article"),
      },
      { path: "/p/:slug", loader: warm((p) => `/publications/${p.slug}`), lazy: page(() => import("./pages/Publication"), "Publication") },
      { path: "/c/:name", lazy: page(() => import("./pages/Publication"), "Category") },
      { path: "/me", lazy: page(() => import("./pages/Shelves"), "Shelves") },
      { path: "/following", lazy: page(() => import("./pages/Shelves"), "Following") },
      { path: "/u/:handle", lazy: page(() => import("./pages/Shelves"), "Profile") },
      { path: "/account", lazy: page(() => import("./pages/Account"), "Account") },
      { path: "/account/edit", lazy: page(() => import("./pages/Account"), "EditProfile") },
      { path: "/friends", lazy: page(() => import("./pages/Friends"), "Friends") },
      { path: "/u/:handle/friends", lazy: page(() => import("./pages/Friends"), "UserFriends") },
      { path: "/u/:handle/ratings", lazy: page(() => import("./pages/Friends"), "UserRatings") },
      { path: "/account/settings", lazy: page(() => import("./pages/Account"), "AccountSettings") },
      { path: "/welcome", lazy: page(() => import("./pages/Welcome"), "Welcome") },
      { path: "*", lazy: page(() => import("./pages/Shelves"), "NotFound") },
    ],
  },
  // Dev-only schema canvas (scripts/vite-schema-plugin.ts). The constant-false branch is dropped
  // from production builds, so no schema code ships (e2e/schema-prod.spec.ts checks dist/).
  ...(import.meta.env.DEV ? [{ path: "/schema", lazy: page(() => import("./schema/SchemaPage"), "SchemaPage") }] : []),
]);

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>
  </StrictMode>,
);
