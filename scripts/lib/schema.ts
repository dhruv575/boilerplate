/**
 * Schema introspection for the dev-only schema canvas (/schema, scripts/vite-schema-plugin.ts),
 * `bun run schema:docs` and its staleness check. Node-compatible (the Vite plugin runs on Node):
 * no Bun APIs here.
 *
 * The source of truth is the database itself: sqlite_master + pragma_table_info /
 * foreign_key_list / index_list / index_info, triggers and FTS5 virtual tables. Which migration
 * added a table, column, index or trigger comes from applying migrations/ one by one to a fresh
 * D1 and diffing the snapshots.
 */
import { mkdtempSync, readdirSync, readFileSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, relative } from "node:path";

import type { Column, Domain, ForeignKey, Index, Migration, Plan, ServerQuery, Snapshot, Table, Trigger } from "../../src/client/schema/model";

type Row = Record<string, unknown>;
const all = async <T = Row>(db: D1Database, sql: string, ...params: unknown[]) =>
  (
    await db
      .prepare(sql)
      .bind(...params)
      .all<T>()
  ).results;
const q = (name: string) => `"${name.replace(/"/g, '""')}"`;

const DOMAIN_OF: Record<string, Domain> = {
  user: "auth",
  session: "auth",
  account: "auth",
  verification: "auth",
  publication: "catalog",
  article: "catalog",
  article_fts: "catalog",
  rating: "social",
  shelf: "social",
  follow: "social",
  friendship: "social",
};
export const domainOf = (table: string): Domain => DOMAIN_OF[table] ?? "system";

const FTS_SHADOW = /_(data|idx|content|docsize|config)$/;

/** Split a migration into statements, keeping CREATE TRIGGER ... BEGIN ... END; whole (as test/harness.ts). */
export function splitStatements(sql: string) {
  const statements: string[] = [];
  let current: string[] = [];
  let inBlock = false;
  for (const line of sql.split("\n")) {
    const t = line.trim();
    if (!t || t.startsWith("--")) continue;
    current.push(line);
    if (/\bBEGIN$/i.test(t)) inBlock = true;
    if (inBlock ? /^END;$/i.test(t) : t.endsWith(";")) {
      statements.push(current.join("\n"));
      current = [];
      inBlock = false;
    }
  }
  return statements;
}

function parseTrigger(name: string, table: string, sql: string): Trigger {
  const ev = sql.match(/\b(BEFORE|AFTER|INSTEAD\s+OF)\s+(INSERT|DELETE|UPDATE(?:\s+OF\s+[\w\s,"]+?)?)\s+ON\b/i);
  const event = ev ? `${ev[1]!.toLowerCase()} ${ev[2]!.replace(/\s+/g, " ").toLowerCase()}` : "?";
  const body = sql.slice(sql.search(/\bBEGIN\b/i) + 5);
  const targets = new Map<string, Set<string>>();
  const add = (t: string, cols: string[]) => {
    const set = targets.get(t) ?? new Set<string>();
    for (const c of cols) if (c) set.add(c);
    targets.set(t, set);
  };
  for (const m of body.matchAll(/\bUPDATE\s+"?(\w+)"?\s+SET\s+([\s\S]*?)(?=\bWHERE\b|;)/gi))
    add(
      m[1]!,
      [...m[2]!.matchAll(/(?:^|,)\s*"?(\w+)"?\s*=/g)].map((c) => c[1]!),
    );
  for (const m of body.matchAll(/\bINSERT\s+(?:OR\s+\w+\s+)?INTO\s+"?(\w+)"?\s*(?:\(([^)]*)\))?/gi))
    add(
      m[1]!,
      (m[2] ?? "").split(",").map((c) => c.trim().replace(/"/g, "")),
    );
  for (const m of body.matchAll(/\bDELETE\s+FROM\s+"?(\w+)"?/gi)) add(m[1]!, []);
  return { name, table, event, targets: [...targets].map(([t, cols]) => ({ table: t, columns: [...cols] })), sql, addedIn: null };
}

/** Snapshot of the live schema. `stats` adds row counts and approximate sizes (reads every row: dev only). */
export async function introspect(db: D1Database, { stats = false } = {}): Promise<Snapshot> {
  const master = await all<{ type: string; name: string; tbl_name: string; sql: string | null }>(
    db,
    "SELECT type, name, tbl_name, sql FROM sqlite_master WHERE name NOT LIKE 'sqlite_%' AND name NOT LIKE '_cf_%' AND name <> 'd1_migrations' ORDER BY name",
  );
  const virtual = new Set(master.filter((m) => m.type === "table" && /CREATE\s+VIRTUAL\s+TABLE/i.test(m.sql ?? "")).map((m) => m.name));
  const shadow = (n: string) => [...virtual].some((v) => n.startsWith(`${v}_`) && FTS_SHADOW.test(n.slice(v.length)));
  const triggers = master.filter((m) => m.type === "trigger").map((m) => parseTrigger(m.name, m.tbl_name, m.sql ?? ""));

  const tables: Table[] = [];
  for (const m of master.filter((x) => x.type === "table" && !shadow(x.name))) {
    const cols = await all<{ name: string; type: string; notnull: number; dflt_value: string | null; pk: number }>(
      db,
      "SELECT * FROM pragma_table_info(?)",
      m.name,
    );
    const columns: Column[] = cols.map((c) => ({ name: c.name, type: c.type, notNull: !!c.notnull, pk: c.pk, dflt: c.dflt_value, addedIn: null }));
    const fkRows = await all<{ table: string; from: string; to: string | null; on_delete: string }>(db, "SELECT * FROM pragma_foreign_key_list(?)", m.name);
    const fks: ForeignKey[] = fkRows.map((f) => ({
      from: f.from,
      table: f.table,
      to: f.to ?? columns.find((c) => c.pk)?.name ?? "id",
      onDelete: f.on_delete,
    }));
    const indexes: Index[] = [];
    if (!virtual.has(m.name))
      for (const ix of await all<{ name: string; unique: number; origin: string; partial: number }>(db, "SELECT * FROM pragma_index_list(?)", m.name)) {
        const info = await all<{ seqno: number; name: string | null }>(db, "SELECT * FROM pragma_index_info(?) ORDER BY seqno", ix.name);
        indexes.push({
          name: ix.name,
          unique: !!ix.unique,
          partial: !!ix.partial,
          origin: ix.origin,
          columns: info.map((i) => i.name ?? "(expr)"),
          sql: master.find((x) => x.type === "index" && x.name === ix.name)?.sql ?? null,
          addedIn: null,
        });
      }
    indexes.sort((a, b) => a.name.localeCompare(b.name));
    const ftsSource = virtual.has(m.name) ? (triggers.find((t) => t.targets.some((x) => x.table === m.name))?.table ?? null) : null;
    let rows: number | null = null;
    let bytes: number | null = null;
    if (stats) {
      rows = (await db.prepare(`SELECT count(*) AS n FROM ${q(m.name)}`).first<{ n: number }>())?.n ?? 0;
      if (!virtual.has(m.name) && columns.length)
        bytes =
          (
            await db
              .prepare(`SELECT coalesce(sum(${columns.map((c) => `coalesce(length(CAST(${q(c.name)} AS BLOB)), 0)`).join(" + ")}), 0) AS b FROM ${q(m.name)}`)
              .first<{ b: number }>()
          )?.b ?? 0;
    }
    tables.push({
      name: m.name,
      kind: virtual.has(m.name) ? "fts" : "table",
      domain: domainOf(m.name),
      sql: m.sql ?? "",
      columns,
      indexes,
      fks,
      ftsSource,
      createdIn: null,
      rows,
      bytes,
    });
  }
  return { tables, triggers };
}

export const migrationFiles = (dir = "migrations") =>
  readdirSync(dir)
    .filter((f) => f.endsWith(".sql"))
    .sort();

/** Apply migrations one at a time to a fresh, throwaway D1 and snapshot the schema after each. */
export async function migrationTimeline(dir = "migrations"): Promise<Migration[]> {
  const { getPlatformProxy } = await import("wrangler");
  const tmp = mkdtempSync(join(tmpdir(), "stxcks-schema-"));
  const proxy = await getPlatformProxy<Env>({ configPath: "wrangler.jsonc", persist: { path: tmp } });
  try {
    const db = proxy.env.DB;
    const out: Migration[] = [];
    for (const file of migrationFiles(dir)) {
      const stmts = splitStatements(readFileSync(join(dir, file), "utf8"));
      if (stmts.length) await db.batch(stmts.map((s) => db.prepare(s)));
      out.push({ file, snapshot: await introspect(db) });
    }
    return out;
  } finally {
    await proxy.dispose();
    rmSync(tmp, { recursive: true, force: true });
  }
}

/** Stamp each table/column/index/trigger with the first migration whose snapshot has it. */
export function attribute(s: Snapshot, timeline: Migration[]) {
  const first = <T>(find: (snap: Snapshot) => T | undefined) => timeline.find((m) => find(m.snapshot) !== undefined)?.file ?? null;
  const table = (snap: Snapshot, n: string) => snap.tables.find((t) => t.name === n);
  for (const t of s.tables) {
    t.createdIn = first((snap) => table(snap, t.name));
    for (const c of t.columns) c.addedIn = first((snap) => table(snap, t.name)?.columns.find((x) => x.name === c.name));
    for (const i of t.indexes) i.addedIn = first((snap) => table(snap, t.name)?.indexes.find((x) => x.name === i.name));
  }
  for (const tr of s.triggers) tr.addedIn = first((snap) => snap.triggers.find((x) => x.name === tr.name));
  return s;
}

/** Timeline snapshots stamped against themselves, so each step can highlight what it added. */
export function attributeTimeline(timeline: Migration[]) {
  for (const m of timeline) attribute(m.snapshot, timeline);
  return timeline;
}

/** A cache key for the migrations directory (names + mtimes). */
export const migrationsKey = (dir = "migrations") =>
  migrationFiles(dir)
    .map((f) => `${f}:${statSync(join(dir, f)).mtimeMs}`)
    .join("|");

/* ---------- Server queries ---------- */

const SQL =
  /^\s*(--[^\n]*\n\s*)*(SELECT|INSERT|UPDATE|DELETE|WITH|REPLACE)\b|\b(FROM|INTO|SET|WHERE|JOIN)\b[\s\S]*\b(SELECT|WHERE|VALUES|ORDER BY|LIMIT)\b|\bSELECT\b[\s\S]+\bFROM\b/i;
const looksSql = (s: string) => SQL.test(s) && /\b(FROM|INTO|UPDATE|SET)\b/i.test(s);

type Literal = { file: string; line: number; parts: string[]; exprs: string[] };

/** String and template literals of a TS file (comments skipped), with their start line. */
function literals(file: string, src: string): Literal[] {
  const out: Literal[] = [];
  let i = 0;
  let line = 1;
  const read = (quote: string): Literal => {
    const start = line;
    const parts: string[] = [];
    const exprs: string[] = [];
    let cur = "";
    i++;
    while (i < src.length && src[i] !== quote) {
      const ch = src[i]!;
      if (ch === "\n") line++;
      if (ch === "\\") {
        cur += src[i + 1] === "n" ? "\n" : (src[i + 1] ?? "");
        i += 2;
        continue;
      }
      if (quote === "`" && ch === "$" && src[i + 1] === "{") {
        let depth = 1;
        let j = i + 2;
        while (j < src.length && depth) {
          if (src[j] === "{") depth++;
          else if (src[j] === "}") depth--;
          else if (src[j] === "\n") line++;
          j++;
        }
        parts.push(cur);
        exprs.push(src.slice(i + 2, j - 1).trim());
        cur = "";
        i = j;
        continue;
      }
      cur += ch;
      i++;
    }
    i++;
    parts.push(cur);
    return { file, line: start, parts, exprs };
  };
  while (i < src.length) {
    const ch = src[i]!;
    if (ch === "\n") {
      line++;
      i++;
    } else if (ch === "/" && src[i + 1] === "/") while (i < src.length && src[i] !== "\n") i++;
    else if (ch === "/" && src[i + 1] === "*") {
      const end = src.indexOf("*/", i + 2);
      for (const c of src.slice(i, end)) if (c === "\n") line++;
      i = end + 2;
    } else if (ch === '"' || ch === "'" || ch === "`") out.push(read(ch));
    else i++;
  }
  return out;
}

const walk = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(join(dir, e.name)) : /\.tsx?$/.test(e.name) ? [join(dir, e.name)] : []));

/** Every SQL literal under src/server with its file:line; `${CONST}` fragments are resolved where they are string constants. */
export function serverSql(root = "src/server") {
  const lits: Literal[] = [];
  const consts = new Map<string, Literal>();
  for (const f of walk(root)) {
    const src = readFileSync(f, "utf8");
    const file = relative(process.cwd(), f).replaceAll("\\", "/");
    for (const l of literals(file, src)) lits.push(l);
    for (const m of src.matchAll(/\bconst\s+([A-Z][A-Z0-9_]*)\s*=\s*([`"'])/g)) {
      const at = src.slice(0, m.index! + m[0].length - 1).split("\n").length;
      const lit = lits.find((l) => l.file === file && l.line === at);
      if (lit) consts.set(m[1]!, lit);
    }
  }
  const resolve = (l: Literal, depth = 0): { text: string; pattern: string; dynamic: boolean } => {
    let text = l.parts[0]!;
    let pattern = esc(l.parts[0]!);
    let dynamic = false;
    l.exprs.forEach((e, k) => {
      const c = consts.get(e);
      if (c && depth < 3) {
        const r = resolve(c, depth + 1);
        text += r.text;
        pattern += r.pattern;
        dynamic ||= r.dynamic;
      } else {
        text += "NULL";
        pattern += "[\\s\\S]*?";
        dynamic = true;
      }
      text += l.parts[k + 1]!;
      pattern += esc(l.parts[k + 1]!);
    });
    return { text, pattern, dynamic };
  };
  const constLits = new Set(consts.values());
  return lits
    .filter((l) => looksSql(l.parts.join(" ")) && !constLits.has(l))
    .map((l) => {
      const r = resolve(l);
      return { file: l.file, line: l.line, sql: norm(r.text), pattern: norm(r.pattern), dynamic: r.dynamic };
    });
}

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
export const norm = (sql: string) => sql.replace(/\s+/g, " ").trim();

/* ---------- Plans (shared with scripts/check-queries.ts) ---------- */

/** Tables large enough that a full SCAN is a finding (optimizing-queries Q3). */
export const LARGE = new Set(["article", "rating", "shelf", "follow", "friendship", "user", "session", "account", "publication", "article_fts"]);
export type AllowEntry = { match: string; table: string; reason: string };

/** alias -> table, from FROM/JOIN clauses. */
export function aliases(sql: string) {
  const map = new Map<string, string>();
  for (const m of sql.matchAll(/\b(?:FROM|JOIN)\s+"?(\w+)"?(?:\s+(?:AS\s+)?(?!ON\b|WHERE\b|JOIN\b|LEFT\b|INNER\b|GROUP\b|ORDER\b|LIMIT\b|USING\b)(\w+))?/gi)) {
    map.set(m[1]!, m[1]!);
    if (m[2]) map.set(m[2], m[1]!);
  }
  return map;
}

/** Tables a statement reads or writes. */
export function tablesIn(sql: string, known: Set<string>) {
  const out = new Set<string>();
  for (const m of sql.matchAll(/\b(?:FROM|JOIN|INTO|UPDATE)\s+"?(\w+)"?/gi)) if (known.has(m[1]!)) out.add(m[1]!);
  return [...out];
}

/** Numbered (?1) and positional (?) parameters; positional ones take the next indexes. */
export const paramCount = (sql: string) => Math.max(0, ...[...sql.matchAll(/\?(\d+)/g)].map((m) => Number(m[1]))) + (sql.match(/\?(?!\d)/g) ?? []).length;

export async function explain(db: D1Database, sql: string): Promise<Plan> {
  return (
    await db
      .prepare(`EXPLAIN QUERY PLAN ${sql}`)
      .bind(...Array.from({ length: paramCount(sql) }, () => null))
      .all<{ id: number; detail: string }>()
  ).results.map((r) => ({ id: r.id, detail: r.detail }));
}

/** Plan lines that are full SCANs of large tables and not allowlisted. */
export function scansIn(sql: string, plan: Plan, allowlist: AllowEntry[]) {
  const flat = norm(sql);
  const map = aliases(sql);
  const out: { table: string; detail: string }[] = [];
  for (const { detail } of plan) {
    const m = detail.match(/^SCAN (\w+)/);
    if (!m) continue;
    // An index-ordered walk that stops at LIMIT reads only the rows it returns.
    if (/USING (COVERING )?INDEX/.test(detail) && /\bLIMIT\b/i.test(flat)) continue;
    if (/VIRTUAL TABLE/.test(detail)) continue; // FTS5 MATCH, not a table walk (Q17)
    const table = map.get(m[1]!) ?? m[1]!;
    if (!LARGE.has(table)) continue;
    if (allowlist.some((a) => a.table === table && flat.includes(a.match))) continue;
    out.push({ table, detail });
  }
  return out;
}

/* ---------- Query report (written by scripts/check-queries.ts) ---------- */

export const REPORT = "node_modules/.cache/stxcks/query-report.json";
export type QueryReport = {
  at: string;
  endpoints: { name: string; path: string; rows: number; budget: number | null }[];
  statements: { sql: string; endpoint: string; rowsRead: number }[];
};

export function readReport(): QueryReport | null {
  try {
    return JSON.parse(readFileSync(REPORT, "utf8")) as QueryReport;
  } catch {
    return null;
  }
}

/** Server SQL with plans (EXPLAINed on `db`) and the last measured rows read per endpoint. */
export async function serverQueries(db: D1Database, known: Set<string>): Promise<ServerQuery[]> {
  const allowlist = JSON.parse(readFileSync("lint/query-allowlist.json", "utf8")) as AllowEntry[];
  const report = readReport();
  const out: ServerQuery[] = [];
  for (const s of serverSql()) {
    const re = new RegExp(`^${s.pattern}$`, "i");
    const runtime = (report?.statements ?? []).filter((r) => re.test(norm(r.sql)));
    const sql = s.dynamic && runtime[0] ? norm(runtime[0].sql) : s.sql;
    const tables = tablesIn(sql, known);
    if (!tables.length) continue;
    let plan: Plan | null = null;
    let planError: string | null = null;
    if (/^(SELECT|WITH)\b/i.test(sql))
      try {
        plan = await explain(db, sql);
      } catch (err) {
        planError = s.dynamic ? "Dynamic SQL (built at runtime); run bun run check:queries to capture it." : (err as Error).message;
      }
    const byEndpoint = new Map<string, number>();
    for (const r of runtime) byEndpoint.set(r.endpoint, Math.max(byEndpoint.get(r.endpoint) ?? 0, r.rowsRead));
    out.push({
      file: s.file,
      line: s.line,
      sql,
      tables,
      plan,
      planError,
      scans: plan ? scansIn(sql, plan, allowlist).map((x) => `${x.table}: ${x.detail}`) : [],
      measured: [...byEndpoint].map(([endpoint, rowsRead]) => {
        const e = report!.endpoints.find((x) => x.name === endpoint);
        return { endpoint, rowsRead, budget: e?.budget ?? null, endpointRows: e?.rows ?? 0 };
      }),
    });
  }
  return out;
}

/* ---------- docs/schema.md ---------- */

export function markdown(s: Snapshot, mermaidText: string) {
  const lines = [
    "# Database schema",
    "",
    "Generated by `bun run schema:docs` from `migrations/` (applied to a fresh D1). Do not edit by hand: `bun run check` fails when this file is stale.",
    "Explore it live, with row counts, query plans and the migration timeline, at `/schema` in `bun run dev`.",
    "",
    "```mermaid",
    mermaidText,
    "```",
    "",
  ];
  for (const t of s.tables) {
    lines.push(`## ${t.name}`, "", `${t.kind === "fts" ? "FTS5 virtual table" : "Table"} | domain: ${t.domain} | created in \`${t.createdIn ?? "?"}\``, "");
    if (t.ftsSource) lines.push(`Kept in sync with \`${t.ftsSource}\` by triggers.`, "");
    lines.push("| Column | Type | Keys | Not null | Default | Added in |", "| --- | --- | --- | --- | --- | --- |");
    for (const c of t.columns) {
      const fk = t.fks.find((f) => f.from === c.name);
      const keys = [c.pk ? "PK" : "", fk ? `FK -> ${fk.table}.${fk.to}` : ""].filter(Boolean).join(", ");
      lines.push(`| ${c.name} | ${c.type || "any"} | ${keys} | ${c.notNull ? "yes" : ""} | ${(c.dflt ?? "").replace(/\|/g, "\\|")} | ${c.addedIn ?? ""} |`);
    }
    const ix = t.indexes.filter((i) => i.origin !== "pk");
    if (ix.length) {
      lines.push("", "| Index | Columns | Unique | Partial |", "| --- | --- | --- | --- |");
      for (const i of ix) lines.push(`| ${i.name} | ${i.columns.join(", ")} | ${i.unique ? "yes" : ""} | ${i.partial ? "yes" : ""} |`);
    }
    const tr = s.triggers.filter((x) => x.table === t.name);
    if (tr.length) {
      lines.push("", "| Trigger | Event | Writes |", "| --- | --- | --- |");
      for (const x of tr)
        lines.push(`| ${x.name} | ${x.event} | ${x.targets.map((g) => `${g.table}${g.columns.length ? ` (${g.columns.join(", ")})` : ""}`).join("; ")} |`);
    }
    lines.push("");
  }
  return lines.join("\n");
}
