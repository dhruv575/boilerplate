#!/usr/bin/env bun
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";

import allowlist from "../lint/query-allowlist.json";
/**
 * bun scripts/check-queries.ts — part of `bun run verify` (optimizing-queries Q1, Q3).
 *
 * Calls every measured endpoint in-process against the LOCAL seeded D1 (`bun run setup`), records
 * every SQL statement the server runs, and fails when:
 *  - an endpoint reads more rows than its budget in lint/query-budgets.json (Q1), or
 *  - EXPLAIN QUERY PLAN shows a full SCAN of a large table (Q3) that lint/query-allowlist.json
 *    does not list with a reason.
 * Statements are collected at runtime, so SQL fragments (ARTICLE_SELECT, FRIEND_IDS) are resolved.
 */
import budgets from "../lint/query-budgets.json";
import type { Plan } from "../src/client/schema/model";
import { DB, call, cookie, dispose, endpoints, probe, rawDb } from "./lib/probe";
import { type AllowEntry, explain, norm, REPORT, type QueryReport, scansIn } from "./lib/schema";

const problems: string[] = [];
const seen = new Map<string, { sql: string; where: string }>(); // normalized sql -> original + first endpoint
// Per-statement rows read for the schema canvas (/schema) inspect panel.
const report: QueryReport = { at: new Date().toISOString(), endpoints: [], statements: [] };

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
  report.endpoints.push({ name, path, rows, budget: budget ?? null });
  for (const s of probe.log) if (s.sql !== "(batch)") report.statements.push({ sql: s.sql, endpoint: name, rowsRead: s.rowsRead });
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

let scans = 0;
for (const [flat, { sql, where }] of seen) {
  if (!/^\s*(SELECT|WITH)/i.test(flat)) continue;
  let plan: Plan;
  try {
    plan = await explain(rawDb, sql);
  } catch (err) {
    problems.push(`${where}: could not EXPLAIN a statement (${(err as Error).message}): ${flat.slice(0, 160)}`);
    continue;
  }
  for (const { table, detail } of scansIn(sql, plan, allowlist as AllowEntry[])) {
    scans++;
    problems.push(
      `${where}: full SCAN of ${table} ("${detail}") in: ${flat.slice(0, 220)}${flat.length > 220 ? "..." : ""}\n  Fix: add or use an index whose prefix matches the WHERE/ORDER BY (optimizing-queries Q3, Q6), or list it in lint/query-allowlist.json with { match, table, reason }.`,
    );
  }
}

await dispose();
mkdirSync(dirname(REPORT), { recursive: true });
writeFileSync(REPORT, JSON.stringify(report));
console.log(`\n${seen.size} distinct statements explained, ${scans} unexpected scans.`);
if (problems.length) {
  console.error(`\ncheck-queries failed:\n- ${problems.join("\n- ")}`);
  process.exit(1);
}
console.log("queries ok");
