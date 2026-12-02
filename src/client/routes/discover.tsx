import { useLoaderData } from "react-router";

import type { PageData } from "../../shared/page";
import { clientPage, pageHeaders, pageLoader, pageMeta, useSeed } from "../lib/page";
import { Discover } from "../pages/Discover";

const key = () => "/feed";
export const loader = pageLoader(key);
export const clientLoader = clientPage(key);
export const meta = pageMeta;
export const headers = pageHeaders;

export default function Route() {
  useSeed(useLoaderData<PageData>());
  return <Discover />;
}
