#!/usr/bin/env bun
/**
 * bun scripts/check-canvas.ts — part of `bun run verify` (ui U31).
 *
 * The design canvas component sheet (src/client/canvas/registry.tsx) must cover every component
 * exported from src/client/ui and src/client/components, and every component named in the ui
 * skill's inventory table. Fails on a missing entry, an entry whose file is wrong, a dangling
 * entry (the component no longer exists), or an entry with neither variants nor a skip reason.
 */
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

const ROOT = "src/client";
const registry = readFileSync(`${ROOT}/canvas/registry.tsx`, "utf8");
const entries = new Map<string, { file: string; body: string }>();
// Each entry starts with `name: "X", file: "dir/file.tsx"` (oxfmt may break the object over lines).
for (const m of registry.matchAll(/name:\s*"(\w+)",\s*file:\s*"([\w/.-]+)",([\s\S]*?)(?=\n\s*\{\s*\n?\s*name:|\n\];)/g))
  entries.set(m[1]!, { file: m[2]!, body: m[3]! });

/** Exported components: PascalCase functions and consts (not SCREAMING_CASE values or types). */
function exportedComponents(dir: string): { name: string; file: string }[] {
  const out: { name: string; file: string }[] = [];
  for (const f of readdirSync(join(ROOT, dir))) {
    if (!/\.tsx?$/.test(f)) continue;
    const src = readFileSync(join(ROOT, dir, f), "utf8");
    for (const m of src.matchAll(/^export\s+(?:const|function)\s+([A-Z][a-z]\w*)/gm)) out.push({ name: m[1]!, file: `${dir}/${f}` });
  }
  return out;
}

const problems: string[] = [];
const exported = [...exportedComponents("ui"), ...exportedComponents("components")];
for (const c of exported) {
  const e = entries.get(c.name);
  if (!e)
    problems.push(
      `${c.name} (${c.file}) is not in the canvas registry. Add { name: "${c.name}", file: "${c.file}", group, variants: [...] } to src/client/canvas/registry.tsx (or skip: "<why and where to see it>").`,
    );
  else if (e.file !== c.file) problems.push(`registry entry ${c.name} says file "${e.file}", but it is exported from ${c.file}.`);
  else if (!/variants:\s*[[\w]/.test(e.body) && !/skip:\s*"[^"]{8,}"/.test(e.body))
    problems.push(`registry entry ${c.name} needs variants, or a skip reason saying where to see it.`);
}
for (const name of entries.keys())
  if (!exported.some((c) => c.name === name)) problems.push(`registry entry ${name} has no exported component (renamed or deleted?). Remove or rename it.`);

const skill = readFileSync(".agents/skills/ui/SKILL.md", "utf8");
const table = skill.slice(skill.indexOf("## 2. Inventory"), skill.indexOf("## 3."));
for (const m of table.matchAll(/`([A-Z][a-z]\w*)`/g))
  if (exported.some((c) => c.name === m[1]) && !entries.has(m[1]!)) problems.push(`${m[1]} is in the ui skill inventory but not in the canvas registry.`);

const shown = [...entries.values()].filter((e) => !/\bskip:\s*"/.test(e.body)).length;
console.log(`canvas registry: ${entries.size}/${exported.length} exported components (${shown} rendered, ${entries.size - shown} skipped with a reason)`);
if (problems.length) {
  console.error(`\n${problems.length} canvas registry problem(s) (ui U31: .agents/skills/ui/SKILL.md):\n${problems.map((p) => `  - ${p}`).join("\n")}`);
  process.exit(1);
}
