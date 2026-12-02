#!/usr/bin/env bun
/**
 * bun scripts/check-skills.ts — part of `bun run verify`.
 *
 * Every checklist item in .agents/skills/<skill>/SKILL.md must be tagged in lint/coverage.json:
 *   { "<skill>": { "<ID>": { "enforcedBy": ["lint:<rule>" | "test:<file>[#<ID or text>]" | "check:<script>" | "manual"], "reason": "..." } } }
 * Fails when an item is untagged, a tag points at a rule that is not enabled, a file or script that
 * does not exist, a test file that never mentions the item, or a "manual" tag without a reason.
 * Prints the share of items enforced automatically per skill.
 */
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { parse as parseJsonc } from "./lib/jsonc";

type Entry = { enforcedBy: string | string[]; reason: string };
const coverage = JSON.parse(readFileSync("lint/coverage.json", "utf8")) as Record<string, Record<string, Entry> | string>;
const lintrc = parseJsonc(readFileSync(".oxlintrc.json", "utf8")) as { rules: Record<string, unknown>; categories?: Record<string, string> };
const enabled = (rule: string) => {
  const v = lintrc.rules[rule];
  const level = Array.isArray(v) ? v[0] : v;
  return level !== undefined && level !== "off" && level !== 0;
};

const problems: string[] = [];
const rows: { skill: string; total: number; auto: number; manual: string[] }[] = [];

for (const skill of readdirSync(".agents/skills")) {
  const md = readFileSync(join(".agents/skills", skill, "SKILL.md"), "utf8");
  const list = md.slice(md.indexOf("## Checklist"));
  const ids = [...new Set([...list.matchAll(/^(?:- \[ \] |\| )([A-Z]\d+)\b/gm)].map((m) => m[1]!))];
  if (!ids.length) problems.push(`${skill}: no checklist ids found under "## Checklist"`);
  const map = (coverage[skill] ?? {}) as Record<string, Entry>;
  let auto = 0;
  const manual: string[] = [];
  for (const id of ids) {
    const e = map[id];
    if (!e) {
      problems.push(
        `${skill} ${id}: not tagged in lint/coverage.json. Add { "enforcedBy": [...], "reason": "..." }; prefer a lint rule or test over "manual".`,
      );
      continue;
    }
    if (!e.reason?.trim()) problems.push(`${skill} ${id}: give a reason.`);
    const tags = Array.isArray(e.enforcedBy) ? e.enforcedBy : [e.enforcedBy];
    let automated = false;
    for (const t of tags) {
      const [kind, ...rest] = t.split(":");
      const target = rest.join(":");
      if (kind === "manual") continue;
      automated = true;
      if (kind === "lint") {
        if (!enabled(target)) problems.push(`${skill} ${id}: lint rule "${target}" is not enabled in .oxlintrc.json.`);
      } else if (kind === "test") {
        const [file, needle] = target.split("#");
        if (!file || !existsSync(file)) problems.push(`${skill} ${id}: test file "${file}" does not exist.`);
        else if (needle && !readFileSync(file, "utf8").includes(needle)) problems.push(`${skill} ${id}: "${file}" has no test mentioning "${needle}".`);
      } else if (kind === "check") {
        if (!existsSync(`scripts/${target}.ts`)) problems.push(`${skill} ${id}: script scripts/${target}.ts does not exist.`);
      } else problems.push(`${skill} ${id}: unknown tag "${t}" (lint:, test:, check: or manual).`);
    }
    if (automated) auto++;
    else manual.push(id);
  }
  for (const id of Object.keys(map))
    if (!ids.includes(id)) problems.push(`${skill} ${id}: tagged in coverage.json but not in the checklist (renamed or removed?).`);
  rows.push({ skill, total: ids.length, auto, manual });
}

for (const s of Object.keys(coverage)) if (!s.startsWith("$") && !rows.some((r) => r.skill === s)) problems.push(`coverage.json lists unknown skill "${s}".`);

const pct = (a: number, b: number) => `${Math.round((a / Math.max(b, 1)) * 100)}%`;
console.log("skill               automated");
for (const r of rows)
  console.log(
    `${r.skill.padEnd(20)}${`${r.auto}/${r.total}`.padEnd(8)}${pct(r.auto, r.total).padEnd(6)}${r.manual.length ? `manual: ${r.manual.join(", ")}` : ""}`,
  );
const all = rows.reduce((a, r) => [a[0]! + r.auto, a[1]! + r.total], [0, 0]);
console.log(`${"total".padEnd(20)}${`${all[0]}/${all[1]}`.padEnd(8)}${pct(all[0]!, all[1]!)}`);

if (problems.length) {
  console.error(`\ncheck-skills failed:\n- ${problems.join("\n- ")}`);
  process.exit(1);
}
console.log("skills ok");
