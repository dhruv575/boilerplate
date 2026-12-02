/*
 * Design canvas entry (dev only). entry.client.tsx imports this behind `import.meta.env.DEV`, so
 * none of it ships: Vite drops the branch and the dynamic import from production builds (asserted
 * by e2e/canvas-prod.spec.ts). The canvas pages themselves are dev-only routes (src/client/routes.ts).
 *
 * Starts fixture mode when the URL has `?fixture=<name>` (fixture-mode.ts), before hydration.
 */
import { startFixtureMode } from "./fixture-mode";
import { isFixture } from "./fixtures";

export function bootCanvas() {
  const params = new URLSearchParams(location.search);
  const f = params.get("fixture");
  if (isFixture(f)) startFixtureMode(f, params);
}
