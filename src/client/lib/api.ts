import { useCallback, useEffect, useState, useSyncExternalStore } from "react";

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

/*
 * A tiny stale-while-revalidate cache. Every useQuery(key) shares one entry, and
 * invalidate(prefix) refetches anything mounted under that prefix. Swap for
 * TanStack Query if your app outgrows it.
 */
type Entry = { data?: unknown; error?: Error; promise?: Promise<void> };
const cache = new Map<string, Entry>();
const listeners = new Set<() => void>();
let version = 0;
const emit = () => {
  version++;
  for (const l of listeners) l();
};

function load(key: string) {
  const entry = cache.get(key) ?? {};
  if (entry.promise) return entry.promise;
  entry.promise = api<unknown>(key)
    .then((data) => {
      cache.set(key, { data });
    })
    .catch((error: Error) => {
      cache.set(key, { data: entry.data, error });
    })
    .finally(emit);
  cache.set(key, entry);
  return entry.promise;
}

export function useQuery<T>(key: string | null) {
  useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => version,
  );
  useEffect(() => {
    if (key) void load(key);
  }, [key]);
  const entry = key ? cache.get(key) : undefined;
  const refetch = useCallback(() => (key ? load(key) : Promise.resolve()), [key]);
  return {
    data: entry?.data as T | undefined,
    error: entry?.error,
    loading: Boolean(key) && entry?.data === undefined && !entry?.error,
    refetch,
  };
}

export function invalidate(prefix = "/") {
  for (const key of [...cache.keys()]) {
    if (key.startsWith(prefix)) {
      const entry = cache.get(key)!;
      cache.set(key, { data: entry.data });
      void load(key);
    }
  }
}

/** Optimistically patch cached responses (e.g. shelf status) before the server answers. */
export function patchCache(fn: (key: string, data: unknown) => unknown) {
  for (const [key, entry] of cache) {
    if (entry.data !== undefined) cache.set(key, { ...entry, data: fn(key, entry.data) });
  }
  emit();
}

export function useMutation<A extends unknown[], R>(fn: (...args: A) => Promise<R>) {
  const [pending, setPending] = useState(false);
  const run = useCallback(
    async (...args: A) => {
      setPending(true);
      try {
        return await fn(...args);
      } finally {
        setPending(false);
      }
    },
    [fn],
  );
  return [run, pending] as const;
}
