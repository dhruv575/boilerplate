/*
 * Design canvas entry (dev only). main.tsx imports this behind `import.meta.env.DEV`, so none
 * of it ships: Vite drops the branch and the dynamic import from production builds (asserted
 * by e2e/canvas-prod.spec.ts; the Worker 404s /canvas in production).
 *
 * - Starts fixture mode when the URL has `?fixture=<name>` (fixture-mode.ts).
 * - Returns the canvas routes: /canvas (board), /canvas/components (component sheet),
 *   /canvas/fail (forced route errors for the error screens).
 */
import type { RouteObject } from "react-router";

import { RouteError } from "../components/RouteError";
import { startFixtureMode } from "./fixture-mode";
import { isFixture } from "./fixtures";

function failLoader({ request }: { request: Request }): never {
  const kind = new URL(request.url).searchParams.get("kind");
  // The message the browser uses for a missing chunk, so RouteError shows "Starter was updated".
  if (kind === "chunk") throw new TypeError("Failed to fetch dynamically imported module: /assets/Article-old.js");
  throw new Error("Canvas fixture: forced route error");
}

export function bootCanvas(): RouteObject[] {
  const params = new URLSearchParams(location.search);
  const f = params.get("fixture");
  if (isFixture(f)) startFixtureMode(f, params);
  return [
    { path: "/canvas", lazy: async () => ({ Component: (await import("./Board")).Board }) },
    { path: "/canvas/components", lazy: async () => ({ Component: (await import("./ComponentSheet")).ComponentSheet }) },
    { path: "/canvas/fail", loader: failLoader, Component: () => null, ErrorBoundary: RouteError },
  ];
}
