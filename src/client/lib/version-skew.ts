/*
 * Version skew: after a deploy, a tab running the old build asks for hashed chunks that no
 * longer exist (Workers static assets only serve the current version). We reload once,
 * keyed by the running build, and otherwise show the "Starter was updated" screen.
 */

/** The running build's id: the hash in the entry script name (index-<hash>.js). */
export function buildId(): string {
  const src = document.querySelector<HTMLScriptElement>('script[type="module"][src*="/assets/"]')?.src ?? "";
  return src.match(/index-([\w-]+)\.js/)?.[1] ?? "dev";
}

import { isChunkError } from "./chunk-error";

export { isChunkError };

/**
 * One hard reload per build. Returns true if a reload was started (caller should render
 * nothing and wait), false if we already tried for this build (show the update screen).
 */
export function reloadOnce(): boolean {
  const key = `starter-reloaded-for:${buildId()}`;
  try {
    if (sessionStorage.getItem(key)) return false;
    sessionStorage.setItem(key, "1");
  } catch {
    return false; // no storage: can't guard a loop, let the user decide
  }
  location.reload();
  return true;
}

/** Route `lazy` wrapper: on a chunk failure start the reload and never settle (no error flash). */
export function recoverChunk<T>(err: unknown): Promise<T> {
  if (isChunkError(err) && reloadOnce()) return new Promise<T>(() => {});
  throw err;
}
