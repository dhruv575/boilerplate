import "./styles/app.css";
import { QueryClientProvider } from "@tanstack/react-query";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { createBrowserRouter, RouterProvider } from "react-router";
import { Layout } from "./components/Layout";
import { prefetch, queryClient } from "./lib/api";
import { applyTheme } from "./lib/theme";
// Search is in the main bundle: tapping search must mount its input in the same frame,
// or keystrokes land in the focus proxy while a chunk downloads (see mobile-web M1).
import { Search } from "./pages/Search";

applyTheme();
// The Worker injected per-route head tags for crawlers; <Seo> owns them from here on.
document.querySelectorAll("[data-ssr]").forEach((el) => el.remove());

/*
 * Route-level code splitting: each page is its own chunk (react-router `lazy`).
 * Layout (header, tab bar) stays in the main bundle so chrome renders immediately.
 * Hovering a link preloads the destination chunk and data (components/articles.tsx).
 */
/**
 * After a deploy, an open tab's old chunks no longer exist. Reload once to pick up the
 * new build instead of showing an error (guarded so a real outage can't loop).
 */
function reloadForNewBuild(err: unknown): never {
  const KEY = "stacks-chunk-reload";
  try {
    if (Date.now() - Number(sessionStorage.getItem(KEY) ?? 0) > 30_000) {
      sessionStorage.setItem(KEY, String(Date.now()));
      location.reload();
    }
  } catch {
    /* storage unavailable: fall through to the error */
  }
  throw err;
}
window.addEventListener("vite:preloadError", (e) => {
  e.preventDefault();
  reloadForNewBuild((e as Event & { payload?: unknown }).payload);
});

const page =
  <K extends string>(load: () => Promise<Record<K, React.ComponentType>>, name: K) =>
  async () => ({ Component: (await load().catch(reloadForNewBuild))[name] });

/** Start the page's data request alongside its chunk download; never blocks navigation. */
const warm = (key: (p: Record<string, string | undefined>) => string) => ({ params }: { params: Record<string, string | undefined> }) => {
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
  {
    element: <Layout />,
    HydrateFallback: () => null,
    children: [
      { path: "/", loader: warm(() => "/discover"), lazy: page(() => import("./pages/Discover"), "Discover") },
      { path: "/search", Component: Search },
      { path: "/a/:id", loader: warm((p) => (preloadHero(p.id), `/articles/${p.id}`)), lazy: page(() => import("./pages/Article"), "Article") },
      { path: "/p/:slug", loader: warm((p) => `/publications/${p.slug}`), lazy: page(() => import("./pages/Publication"), "Publication") },
      { path: "/c/:name", lazy: page(() => import("./pages/Publication"), "Category") },
      { path: "/me", lazy: page(() => import("./pages/Shelves"), "Shelves") },
      { path: "/following", lazy: page(() => import("./pages/Shelves"), "Following") },
      { path: "/u/:handle", lazy: page(() => import("./pages/Shelves"), "Profile") },
      { path: "/account", lazy: page(() => import("./pages/Account"), "Account") },
      { path: "/account/edit", lazy: page(() => import("./pages/Account"), "EditProfile") },
      { path: "/welcome", lazy: page(() => import("./pages/Welcome"), "Welcome") },
      { path: "*", lazy: page(() => import("./pages/Shelves"), "NotFound") },
    ],
  },
]);

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>
  </StrictMode>,
);
