/*
 * Browser entry (React Router framework mode): hydrate the server-rendered document.
 */
import { StrictMode, startTransition } from "react";
import { hydrateRoot } from "react-dom/client";
import { HydratedRouter } from "react-router/dom";

import { applyTheme } from "./lib/theme";
import { reloadOnce } from "./lib/version-skew";

applyTheme();
// Dev only: the design canvas fixture mode (answers /api/* from fixtures). The branch and the
// import are removed from production builds (e2e/canvas-prod.spec.ts checks the bundle).
if (import.meta.env.DEV) (await import("./canvas/boot")).bootCanvas();
// Preload failures (modulepreload of a deleted chunk after a deploy) take the one-time reload path.
window.addEventListener("vite:preloadError", (e) => {
  if (reloadOnce()) e.preventDefault();
});

startTransition(() => {
  hydrateRoot(
    document,
    <StrictMode>
      <HydratedRouter />
    </StrictMode>,
  );
});
