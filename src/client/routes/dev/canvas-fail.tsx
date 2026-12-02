import { RouteError } from "../../components/RouteError";

/** Dev only: forced route errors for the canvas error screens. */
export function clientLoader({ request }: { request: Request }): never {
  const kind = new URL(request.url).searchParams.get("kind");
  // The message the browser uses for a missing chunk, so RouteError shows "Starter was updated".
  if (kind === "chunk") throw new TypeError("Failed to fetch dynamically imported module: /assets/Post-old.js");
  throw new Error("Canvas fixture: forced route error");
}
clientLoader.hydrate = true as const;
export function HydrateFallback() {
  return null;
}
export const ErrorBoundary = RouteError;
export default function Fail() {
  return null;
}
