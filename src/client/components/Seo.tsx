/*
 * Head tags on client-side navigations (React 19 hoists these into <head>).
 * The first HTML response gets its tags from the route's `meta` export (server SEO from D1,
 * src/server/seo.ts); while that page is showing, this renders nothing so there is one owner.
 * Keep the title format and index rules in sync with the server.
 */
import { useMatches } from "react-router";

import { DEFAULT_DESCRIPTION, type PageData, SITE, TAGLINE } from "../../shared/page";

export function Seo({ title, description, path, index = true }: { title: string; description?: string; path?: string; index?: boolean }) {
  const leaf = useMatches().at(-1);
  if ((leaf?.loaderData as PageData | undefined)?.seo) return null;
  const full = title === SITE ? `${SITE} | ${TAGLINE}` : `${title} | ${SITE}`;
  return (
    <>
      <title>{full}</title>
      <meta name="description" content={description || DEFAULT_DESCRIPTION} />
      {index && path && typeof location !== "undefined" && <link rel="canonical" href={`${location.origin}${path}`} />}
      <meta name="robots" content={index ? "index, follow" : "noindex, follow"} />
    </>
  );
}
