import { useLoaderData } from "react-router";

import type { PageData } from "../../shared/page";
import { Layout } from "../components/Layout";
import { clientPage, pageLoader, useSeed } from "../lib/page";

/** App chrome (header, tab bar, sheets). Its loader seeds the session so the first HTML shows who is signed in. */
const key = () => "/session";
export const loader = pageLoader(key);
export const clientLoader = clientPage(key);

export default function Route() {
  useSeed(useLoaderData<PageData>());
  return <Layout />;
}
