/*
 * Client-side head tags for SPA navigation (React 19 hoists these into <head>).
 * The Worker injects the same tags into the first HTML response (src/server/seo.ts);
 * main.tsx removes those `data-ssr` tags at boot so there's one owner. Keep the
 * title format and index rules in sync with the server.
 */
const SITE = "Stxcks";
const DEFAULT_DESCRIPTION = "Ratings and notes from readers on the best Substack articles. See what's worth reading, then rate it yourself.";

export function Seo({ title, description, path, index = true }: { title: string; description?: string; path?: string; index?: boolean }) {
  const full = title === SITE ? `${SITE} | What's worth reading on Substack` : `${title} | ${SITE}`;
  return (
    <>
      <title>{full}</title>
      <meta name="description" content={description || DEFAULT_DESCRIPTION} />
      {index && path && <link rel="canonical" href={`${location.origin}${path}`} />}
      <meta name="robots" content={index ? "index, follow" : "noindex, follow"} />
    </>
  );
}
