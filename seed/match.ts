/**
 * Does a feed plausibly belong to the publication we meant? Used by validate.mjs and
 * prune.mjs to drop look-alikes (e.g. we asked for "Stratechery" and got a feed titled "BT").
 *
 * Every significant word of the intended name must appear in the feed's title or author,
 * or the whole intended name must appear in it. The URL is NOT evidence: candidate URLs
 * were often built from the name, so they would always "match".
 */
const STOP = new Set(["the", "a", "an", "of", "and", "newsletter", "substack", "by", "with", "on", "in", "from", "s", "with", "dr", "phd"]);

const fold = (s) =>
  String(s ?? "")
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[’']/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

export function nameMatches(intended, title, author) {
  const want = fold(intended);
  if (!want) return true;
  const evidence = `${fold(title)} ${fold(author)}`;
  const compact = (s) => s.replace(/ /g, "");
  if (compact(evidence).includes(compact(want))) return true;
  const sig = (s) => fold(s).split(" ").filter((t) => t.length >= 3 && !STOP.has(t));
  const within = (tokens, hay) => tokens.length > 0 && tokens.every((t) => hay.includes(t) || compact(hay).includes(t));
  // Intended name fully present in the feed's title/author ("Glenn Loury" ⊂ "Glenn Loury")…
  if (within(sig(want), evidence)) return true;
  // …or the feed's title, or its author's full name, is contained in what we intended
  // ("The Ankler" ⊂ "The Ankler (Richard Rushfield)", "Barb McQuade" ⊂ "Civil Discourse (Barb McQuade)").
  return within(sig(title), want) || within(sig(author), want);
}

export const ACTIVE_SINCE = Date.parse("2025-06-01T00:00:00Z");
