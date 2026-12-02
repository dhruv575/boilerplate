/*
 * Client data layer: TanStack Query.
 *
 * Why TanStack Query over SWR: first-class prefetch (hover/focus intent), cache-wide
 * optimistic patches with snapshot/rollback, and gcTime so Back renders instantly from
 * cache while revalidating. SWR is smaller, but we'd rebuild those three by hand.
 *
 * Query keys are the API path ("/articles/12"), so invalidation by prefix is simple.
 */
import { keepPreviousData, QueryClient, useQuery as useTanstackQuery } from "@tanstack/react-query";

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

export async function api<T>(path: string, init?: RequestInit & { json?: unknown }): Promise<T> {
  const res = await fetch(`/api${path}`, {
    ...init,
    credentials: "same-origin",
    headers: init?.json !== undefined ? { "content-type": "application/json", ...init?.headers } : init?.headers,
    body: init?.json !== undefined ? JSON.stringify(init.json) : init?.body,
  });
  const data = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) throw new ApiError(res.status, data.error ?? `Request failed (${res.status})`);
  return data;
}

export const queryDefaults = {
  staleTime: 30_000, // fresh for 30s: Back and re-visits render instantly with no refetch
  gcTime: 10 * 60_000, // kept 10 min after leaving a page
  retry: (count: number, err: Error) => !(err instanceof ApiError && err.status < 500) && count < 2,
  refetchOnWindowFocus: false,
};

/** The browser's cache. Server renders use a fresh client per request (lib/page.ts serverQueryClient). */
export const queryClient = new QueryClient({ defaultOptions: { queries: queryDefaults } });

/** The query's AbortSignal cancels the request when the key changes (stale searches). */
const fetchKey = ({ queryKey, signal }: { queryKey: readonly unknown[]; signal?: AbortSignal }) => api<unknown>(queryKey[0] as string, { signal });

/**
 * `keepPrevious`: while a new key loads, keep showing the last data (live search),
 * with `stale` true so the UI can mark it as updating.
 */
export function useQuery<T>(key: string | null, opts: { keepPrevious?: boolean } = {}) {
  const q = useTanstackQuery({
    queryKey: [key],
    queryFn: fetchKey,
    enabled: key != null,
    placeholderData: opts.keepPrevious ? keepPreviousData : undefined,
  });
  return {
    data: q.data as T | undefined,
    error: q.error ?? undefined,
    loading: key != null && q.isPending,
    stale: q.isPlaceholderData,
    refetch: q.refetch,
  };
}

/** Warm the cache on intent (hover, focus, touch). Bounded: one key, deduped, respects staleTime. */
export function prefetch(key: string) {
  const conn = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
  if (conn?.saveData) return;
  void queryClient.prefetchQuery({ queryKey: [key], queryFn: fetchKey, staleTime: 30_000 });
}

const byPrefix = (prefix: string) => ({
  predicate: (q: { queryKey: readonly unknown[] }) => typeof q.queryKey[0] === "string" && (q.queryKey[0] as string).startsWith(prefix),
});

/**
 * Mark cached responses stale. By default the ones on screen refetch now (silently: the old
 * data stays until the new arrives). `{ refetch: false }` only marks them, so they refresh on
 * the next visit; use it when a refetch would reshuffle the page the user is acting on.
 */
export function invalidate(prefix = "/", { refetch = true } = {}) {
  void queryClient.invalidateQueries({ ...byPrefix(prefix), refetchType: refetch ? "active" : "none" });
}

/**
 * Optimistically patch every cached response, returning a rollback that restores the
 * exact previous snapshots.
 */
export function patchCache(fn: (key: string, data: unknown) => unknown) {
  const snapshot = queryClient.getQueriesData(byPrefix("/"));
  for (const [queryKey, data] of snapshot) {
    if (data !== undefined) queryClient.setQueryData(queryKey, fn(queryKey[0] as string, data));
  }
  return () => {
    for (const [queryKey, data] of snapshot) queryClient.setQueryData(queryKey, data);
  };
}
