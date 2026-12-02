#!/usr/bin/env bun
/**
 * bun run schema:docs — writes docs/schema.md (Mermaid ERD + table reference) from migrations/,
 * applied one by one to a fresh D1, so the output never depends on local data.
 * `--check` (part of `bun run verify`) fails when docs/schema.md is stale.
 */
import { readFileSync, writeFileSync } from "node:fs";

import { format } from "oxfmt";

import { mermaid } from "../src/client/schema/model";
import { attribute, markdown, migrationTimeline } from "./lib/schema";

const OUT = "docs/schema.md";
const timeline = await migrationTimeline();
const current = attribute(structuredClone(timeline.at(-1)!.snapshot), timeline);
// Formatted exactly as `oxfmt` would (the repo's format check covers docs/).
const config = JSON.parse(readFileSync(".oxfmtrc.json", "utf8")) as Record<string, unknown>;
delete config.$schema;
delete config.ignorePatterns;
const md = (await format(OUT, markdown(current, mermaid(current)), config)).code;

if (process.argv.includes("--check")) {
  let have = "";
  try {
    have = readFileSync(OUT, "utf8");
  } catch {}
  if (have.replace(/\r\n/g, "\n") !== md) {
    console.error(`schema-docs: ${OUT} is stale vs migrations/. Run \`bun run schema:docs\` and commit it.`);
    process.exit(1);
  }
  console.log(`schema docs ok (${current.tables.length} tables)`);
} else {
  writeFileSync(OUT, md);
  console.log(`wrote ${OUT} (${current.tables.length} tables, ${current.tables.reduce((n, t) => n + t.fks.length, 0)} foreign keys)`);
}
