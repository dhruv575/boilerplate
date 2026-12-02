import { type Params, useLoaderData } from "react-router";

import type { PageData } from "../../shared/page";
import { clientPage, pageHeaders, pageLoader, pageMeta, useSeed } from "../lib/page";
import { Followers } from "../pages/People";

const key = (p: Params) => `/users/${encodeURIComponent(p.handle ?? "")}/followers`;
export const loader = pageLoader(key);
export const clientLoader = clientPage(key);
export const meta = pageMeta;
export const headers = pageHeaders;

export default function Route() {
  useSeed(useLoaderData<PageData>());
  return <Followers />;
}
