#!/usr/bin/env bun
/**
 * bun scripts/check-agent-docs.ts — part of `bun run verify`.
 *
 * - Relative links in AGENTS.md, CUSTOMIZE.md and docs/ARCHITECTURE.md point at files that exist,
 *   and #anchors match a heading in the target.
 * - Every .agents/skills/<name> directory appears in AGENTS.md's skills table.
 * - AGENTS.md documents both gates: `bun run check` (per change) and `bun run verify` (milestone/deploy).
 * - .setup-state.json is valid JSON with a known `phase` (other fields optional, typed when present).
 */
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { dirname, join, normalize } from "node:path";

export const PHASES = ["not-started", "spec", "accounts", "brand", "build", "ship", "complete"] as const;
const DOCS = ["AGENTS.md", "CUSTOMIZE.md", "docs/ARCHITECTURE.md"];
const OPTIONAL = new Set(["docs/SPEC.md", "docs/PLAN.md", "PROGRESS.md"]); // written during setup

const slug = (h: string) =>
  h
    .trim()
    .toLowerCase()
    .replace(/[`*]/g, "")
    .replace(/[^\p{L}\p{N}\s-]/gu, "")
    .replace(/\s/g, "-");

export function checkLinks(file: string, md: string, read = (p: string) => readFileSync(p, "utf8"), exists: (p: string) => boolean = existsSync): string[] {
  const problems: string[] = [];
  const body = md.replace(/```[\s\S]*?```/g, "");
  for (const [, target] of body.matchAll(/\]\(([^)\s]+)\)/g)) {
    if (/^(https?:|mailto:)/.test(target!)) continue;
    const [path, anchor] = target!.split("#");
    const resolved = path ? normalize(join(dirname(file), path)).replace(/\\/g, "/") : file;
    if (!exists(resolved)) {
      if (!OPTIONAL.has(resolved)) problems.push(`${file}: link "${target}" points at missing ${resolved}`);
      continue;
    }
    if (anchor && resolved.endsWith(".md")) {
      const headings = [...read(resolved).matchAll(/^#{1,6} (.+)$/gm)].map((m) => slug(m[1]!));
      if (!headings.includes(anchor)) problems.push(`${file}: anchor "#${anchor}" not found in ${resolved}`);
    }
  }
  return problems;
}

export function checkSkillsTable(agents: string, skills: string[]): string[] {
  return skills.filter((s) => !new RegExp(`^\\|\\s*\`${s}\`\\s*\\|`, "m").test(agents)).map((s) => `AGENTS.md: skill "${s}" is missing from the skills table`);
}

export function checkSetupState(text: string): string[] {
  let v: unknown;
  try {
    v = JSON.parse(text);
  } catch (e) {
    return [`.setup-state.json: invalid JSON (${(e as Error).message})`];
  }
  if (!v || typeof v !== "object" || Array.isArray(v)) return [".setup-state.json: must be an object"];
  const o = v as Record<string, unknown>;
  const p: string[] = [];
  if (!PHASES.includes(o.phase as never)) p.push(`.setup-state.json: "phase" must be one of ${PHASES.join(", ")}`);
  for (const k of ["spec", "accounts", "brand", "build", "ship"])
    if (k in o && (typeof o[k] !== "object" || o[k] === null || Array.isArray(o[k]))) p.push(`.setup-state.json: "${k}" must be an object`);
  if ("decisions" in o && !(Array.isArray(o.decisions) && o.decisions.every((d) => typeof d === "string")))
    p.push('.setup-state.json: "decisions" must be a list of strings');
  return p;
}

if (import.meta.main) {
  const problems: string[] = [];
  for (const f of DOCS) {
    if (!existsSync(f)) problems.push(`${f} is missing`);
    else problems.push(...checkLinks(f, readFileSync(f, "utf8")));
  }
  const skills = readdirSync(".agents/skills", { withFileTypes: true })
    .filter((d) => d.isDirectory())
    .map((d) => d.name);
  const agents = readFileSync("AGENTS.md", "utf8");
  problems.push(...checkSkillsTable(agents, skills));
  for (const gate of ["bun run check", "bun run verify"]) if (!agents.includes(gate)) problems.push(`AGENTS.md: must document \`${gate}\``);
  if (!existsSync(".setup-state.json")) problems.push(".setup-state.json is missing");
  else problems.push(...checkSetupState(readFileSync(".setup-state.json", "utf8")));
  if (problems.length) {
    console.error(problems.join("\n"));
    process.exit(1);
  }
  console.log(`agent docs ok: ${DOCS.length} files, ${skills.length} skills listed, setup phase valid`);
}
