/*
 * Route-module plumbing shared by every page in src/client/routes/.
 *
 * Server (first HTML, and crawlers): the route's `loader` asks the Worker for its PageData
 * through `pageContext` (implemented in src/server/pages.ts: SEO from D1 plus the page's API
 * response, fetched in-process from the Hono app). The page renders with real data, and
 * `meta` turns the SEO block into head tags.
 *
 * Client-side navigation: `clientLoader` never blocks on the network. It starts the TanStack
 * Query fetch (prefetch) and returns PageData without SEO; the page shows its skeleton, then
 * data, exactly as before, and <Seo> owns the head tags.
 */
import { QueryClient, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { data, type LoaderFunctionArgs } from "react-router";

import { metaTags, pageContext, type PageData } from "../../shared/page";
import { prefetch, queryDefaults } from "./api";

/** A route loader that returns PageData for `key` (an API path, or null for pages without one). */
export function pageLoader(key: (params: LoaderFunctionArgs["params"]) => string | null) {
  return async (args: LoaderFunctionArgs) => {
    const { page, init } = await args.context.get(pageContext)({ request: args.request, url: args.url }, key(args.params));
    return data(page, init);
  };
}

/** The matching clientLoader: warm the data, never block navigation. */
export function clientPage(key: (params: LoaderFunctionArgs["params"]) => string | null) {
  return ({ params }: { params: LoaderFunctionArgs["params"] }): PageData => {
    const k = key(params);
    if (k) prefetch(k);
    return { seo: null, key: k };
  };
}

export const pageMeta = ({ loaderData }: { loaderData?: unknown }) => metaTags((loaderData as PageData | undefined)?.seo);
export const pageHeaders = ({ loaderHeaders }: { loaderHeaders: Headers }) => loaderHeaders;

/** A QueryClient per server render (never share a cache between requests); the module one in the browser. */
export const serverQueryClient = () => new QueryClient({ defaultOptions: { queries: queryDefaults } });

/** Put the loader's API response into the query cache before the page reads it with useQuery. */
export function useSeed(page: PageData | undefined) {
  const client = useQueryClient();
  useState(() => {
    if (page?.key && page.data !== undefined && client.getQueryData([page.key]) === undefined) client.setQueryData([page.key], page.data);
    return null;
  });
}
