import { isRouteErrorResponse, useRouteError } from "react-router";

import { isChunkError, reloadOnce } from "../lib/version-skew";
import { buttonClass } from "../ui/primitives";

/**
 * Root error screen. A stale build (missing chunk) reloads once silently; if that didn't
 * help, or for any other error, a calm full-page message with one action.
 */
export function RouteError() {
  const error = useRouteError();
  const stale = isChunkError(error);
  if (stale && reloadOnce()) return null;
  const notFound = isRouteErrorResponse(error) && error.status === 404;
  const title = stale ? "Stxcks was updated" : notFound ? "Page not found" : "Something went wrong";
  const body = stale
    ? "A newer version is available. Reload to keep reading."
    : notFound
      ? "That page doesn't exist."
      : "This page hit an error. Reloading usually fixes it.";
  return (
    <main className="grid min-h-[100dvh] place-items-center bg-bg px-[var(--gutter)] pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)] text-fg">
      <div className="w-full max-w-[360px] text-center">
        <h1 className="text-[22px] font-semibold tracking-[-0.03em]">{title}</h1>
        <p className="mt-2 text-[15px] leading-[1.5] text-muted">{body}</p>
        <div className="mt-6 grid gap-2.5">
          {notFound ? (
            <a href="/" className={buttonClass("primary", "md", "h-[44px]")}>
              Go to Discover
            </a>
          ) : (
            <button type="button" className={buttonClass("primary", "md", "h-[44px]")} onClick={() => location.reload()}>
              Reload
            </button>
          )}
        </div>
      </div>
    </main>
  );
}
