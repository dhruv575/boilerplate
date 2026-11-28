/* Stale-chunk detection (pure; unit-tested). */
const MESSAGES = [
  "failed to fetch dynamically imported module", // Chrome
  "error loading dynamically imported module", // Firefox
  "importing a module script failed", // Safari
  "is not a valid javascript mime type", // shell served for a missing chunk
  "unable to preload css",
  "chunkloaderror",
];

export function isChunkError(err: unknown): boolean {
  const msg = (err instanceof Error ? `${err.name} ${err.message}` : String(err ?? "")).toLowerCase();
  return MESSAGES.some((m) => msg.includes(m));
}

