#!/usr/bin/env bun
import allowlist from "../lint/query-allowlist.json";
/**
 * bun scripts/check-queries.ts — part of `bun run check` (optimizing-queries Q1, Q3).
 *
 * Calls every measured endpoint in-process against the LOCAL seeded D1 (`bun run setup`), records
 * every SQL statement the server runs, and fails when:
 *  - an endpoint reads more rows than its budget in lint/query-budgets.json (Q1), or
 *  - EXPLAIN QUERY PLAN shows a full SCAN of a large table (Q3) that lint/query-allowlist.json
 *    does not list with a reason.
 * Statements are collected at runtime, so SQL fragments (ARTICLE_SELECT, FRIEND_IDS) are resolved.
 */
import budgets from "../lint/query-budgets.json";
import { DB, call, cookie, dispose, endpoints, probe, rawDb } from "./lib/probe";

const LARGE = new Set(["article", "rating", "shelf", "follow", "friendship", "user", "session", "account", "publication", "article_fts"]);
const norm = (sql: string) => sql.replace(/\s+/g, " ").trim();
const problems: string[] = [];
const seen = new Map<string, { sql: string; where: string }>(); // normalized sql -> original + first endpoint

const count = await rawDb.prepare("SELECT count(*) AS n FROM article").first<{ n: number }>();
if (!count?.n) {
  console.error("check-queries: the local D1 has no articles. Run `bun run setup` (or `bun run setup --fixture`) first.");
  process.exit(1);
}

for (const [name, path, auth] of endpoints) {
  const init = auth && cookie ? { headers: { cookie } } : undefined;
  probe.log = [];
  await (await call(path, init)).arrayBuffer(); // warm: isolate caches, auth secret
  for (const s of probe.log) if (s.sql !== "(batch)" && !seen.has(norm(s.sql))) seen.set(norm(s.sql), { sql: s.sql, where: name });
  probe.log = [];
  const res = await call(path, init);
  await res.arrayBuffer();
  const rows = probe.log.reduce((n, s) => n + s.rowsRead, 0);
  for (const s of probe.log) if (s.sql !== "(batch)" && !seen.has(norm(s.sql))) seen.set(norm(s.sql), { sql: s.sql, where: name });
  const budget = (budgets as unknown as Record<string, number>)[name];
  if (budget == null) problems.push(`${name}: no rows-read budget in lint/query-budgets.json (measured ${rows}). Add one (optimizing-queries Q1).`);
  else if (rows > budget)
    problems.push(
      `${name} (${path}) read ${rows} rows; budget ${budget}. Find the statement with \`bun scripts/measure-queries.ts --detail "${name}" --explain\` and fix it (optimizing-queries Q1-Q6), or raise the budget with a reason in docs/audit/queries.md.`,
    );
  console.log(`${res.status} ${String(rows).padStart(6)} / ${String(budget ?? "?").padStart(6)} rows  ${name}`);
}

// Cron's selection query.
probe.log = [];
await DB.prepare(`SELECT id, url FROM publication ORDER BY last_polled_at ASC LIMIT ?`).bind(45).all();
for (const s of probe.log) seen.set(norm(s.sql), { sql: s.sql, where: "Cron" });

/** alias -> table, from FROM/JOIN clauses. */
function aliases(sql: string) {
  const map = new Map<string, string>();
  for (const m of sql.matchAll(/\b(?:FROM|JOIN)\s+"?(\w+)"?(?:\s+(?:AS\s+)?(?!ON\b|WHERE\b|JOIN\b|LEFT\b|INNER\b|GROUP\b|ORDER\b|LIMIT\b|USING\b)(\w+))?/gi)) {
    map.set(m[1], m[1]);
    if (m[2]) map.set(m[2], m[1]);
  }
  return map;
}

let scans = 0;
for (const [flat, { sql, where }] of seen) {
  if (!/^\s*(SELECT|WITH)/i.test(flat)) continue;
  // Numbered (?1) and positional (?) parameters; positional ones take the next indexes.
  const params = Math.max(0, ...[...sql.matchAll(/\?(\d+)/g)].map((m) => Number(m[1]))) + (sql.match(/\?(?!\d)/g) ?? []).length;
  let plan: { detail: string }[];
  try {
    plan = (
      await rawDb
        .prepare(`EXPLAIN QUERY PLAN ${sql}`)
        .bind(...Array.from({ length: params }, () => null))
        .all<{ detail: string }>()
    ).results;
  } catch (err) {
    problems.push(`${where}: could not EXPLAIN a statement (${(err as Error).message}): ${flat.slice(0, 160)}`);
    continue;
  }
  const map = aliases(sql);
  for (const { detail } of plan) {
    const m = detail.match(/^SCAN (\w+)/);
    if (!m) continue;
    // An index-ordered walk that stops at LIMIT reads only the rows it returns.
    if (/USING (COVERING )?INDEX/.test(detail) && /\bLIMIT\b/i.test(flat)) continue;
    if (/VIRTUAL TABLE/.test(detail)) continue; // FTS5 MATCH, not a table walk (Q17)
    const table = map.get(m[1]) ?? m[1];
    if (!LARGE.has(table)) continue;
    const allowed = (allowlist as { match: string; table: string; reason: string }[]).find((a) => a.table === table && flat.includes(a.match));
    if (allowed) continue;
    scans++;
    problems.push(
      `${where}: full SCAN of ${table} ("${detail}") in: ${flat.slice(0, 220)}${flat.length > 220 ? "..." : ""}\n  Fix: add or use an index whose prefix matches the WHERE/ORDER BY (optimizing-queries Q3, Q6), or list it in lint/query-allowlist.json with { match, table, reason }.`,
    );
  }
}

await dispose();
console.log(`\n${seen.size} distinct statements explained, ${scans} unexpected scans.`);
if (problems.length) {
  console.error(`\ncheck-queries failed:\n- ${problems.join("\n- ")}`);
  process.exit(1);
}
console.log("queries ok");
