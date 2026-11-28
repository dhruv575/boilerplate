/**
 * bun run ui:find <term...> [--json]
 *
 * Find the existing owner of a UI pattern before building one. Lists exported components,
 * hooks and helpers in src/client/ui and src/client/components whose name, file, doc
 * comment or className text matches every term (case-insensitive), plus their callers.
 *
 *   bun run ui:find row stars        -> RatedRow, StarRow, ...
 *   bun run ui:find "empty state"    -> EmptyAction
 *   bun run ui:find --all            -> the whole inventory
 */
import { Glob } from "bun";

const DIRS = ["src/client/ui", "src/client/components"];
const args = process.argv.slice(2);
const json = args.includes("--json");
const all = args.includes("--all");
const terms = args
  .filter((a) => !a.startsWith("--"))
  .join(" ")
  .toLowerCase()
  .split(/\s+/)
  .filter(Boolean);

if (!terms.length && !all) {
  console.error("usage: bun run ui:find <term...> [--json] | --all");
  process.exit(1);
}

interface Hit {
  name: string;
  kind: string;
  file: string;
  line: number;
  doc: string;
  callers: number;
}

const EXPORT_RE = /^export\s+(?:const|function|class|interface|type)\s+(\w+)/;
const sources = new Map<string, string>();
for (const dir of ["src/client"]) {
  for await (const f of new Glob("**/*.{ts,tsx}").scan(dir)) sources.set(`${dir}/${f}`.replaceAll("\\", "/"), await Bun.file(`${dir}/${f}`).text());
}

const hits: Hit[] = [];
for (const [file, text] of sources) {
  if (!DIRS.some((d) => file.startsWith(d))) continue;
  const lines = text.split("\n");
  lines.forEach((l, i) => {
    const m = EXPORT_RE.exec(l);
    if (!m?.[1]) return;
    const name = m[1];
    // Doc comment directly above (/** ... */ or // lines).
    const doc: string[] = [];
    for (let j = i - 1; j >= 0; j--) {
      const t = (lines[j] ?? "").trim();
      if (t.startsWith("*/") || t.startsWith("*") || t.startsWith("/**") || t.startsWith("//")) doc.unshift(t.replace(/^\/\*\*|\*\/$|^\*|^\/\//g, "").trim());
      else break;
    }
    // The body up to the next export, for className/text matching.
    const end = lines.findIndex((x, k) => k > i && EXPORT_RE.test(x));
    const body = lines.slice(i, end === -1 ? undefined : end).join("\n");
    const hay = `${name} ${file} ${doc.join(" ")} ${body}`.toLowerCase();
    if (!all && !terms.every((t) => hay.includes(t))) return;
    const kind =
      /^[A-Z0-9_]+$/.test(name) || name.startsWith("SAMPLE")
        ? "value"
        : /^[A-Z]/.test(name)
          ? l.includes("interface") || l.includes("type ")
            ? "type"
            : "component"
          : name.startsWith("use")
            ? "hook"
            : "helper";
    const re = new RegExp(`\\b${name}\\b`);
    const callers = [...sources].filter(([f, t]) => f !== file && re.test(t)).length;
    hits.push({ name, kind, file, line: i + 1, doc: doc.filter(Boolean).join(" ").slice(0, 160), callers });
  });
}

// Name matches first, then most-used owners.
const score = (h: Hit) => (terms.some((t) => h.name.toLowerCase().includes(t)) ? 1000 : 0) + h.callers;
hits.sort((a, b) => score(b) - score(a));

if (json) console.log(JSON.stringify(hits, null, 2));
else if (!hits.length) console.log(`No owner found for "${terms.join(" ")}". Try fewer or different words before creating one.`);
else
  for (const h of hits) {
    console.log(`${h.name}  (${h.kind}, ${h.callers} caller files)  ${h.file}:${h.line}`);
    if (h.doc) console.log(`    ${h.doc}`);
  }
