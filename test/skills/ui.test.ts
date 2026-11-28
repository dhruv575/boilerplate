/** ui skill checks that need the whole tree (see lint/coverage.json). */
import { describe, expect, it } from "bun:test";

import { exportsOf, files, read } from "./static";

const OWNERS = [...files("src/client/ui", /\.tsx?$/), ...files("src/client/components", /\.tsx?$/)];
// The design canvas registry renders every component; it must not count as a caller (it would hide dead code).
const ALL = files("src/client", /\.tsx?$/).filter((f) => !f.startsWith("src/client/canvas/"));
const text = new Map(ALL.map((f) => [f, read(f)]));
// Exports that exist for tests or samples rather than for callers.
const INTERNAL = new Set(["_toasts", "hash", "STAR_PATH", "SAMPLE_DETAIL", "SAMPLE_PERSON"]);
const word = (name: string) => new RegExp(`\\b${name}\\b`, "g");

describe("ui", () => {
  it("U7 replaced components are deleted: every export in ui/ and components/ has a caller", () => {
    const dead: string[] = [];
    for (const f of OWNERS) {
      const src = text.get(f)!;
      for (const name of exportsOf(src)) {
        if (INTERNAL.has(name)) continue;
        const elsewhere = [...text].some(([g, t]) => g !== f && word(name).test(t));
        const inFile = (src.match(word(name)) ?? []).length > 1; // used by its own module beyond the declaration
        if (!elsewhere && !inFile) dead.push(`${f}: ${name}`);
      }
    }
    expect(dead, "delete these or use them (bun run ui:find --all shows 0 caller files)").toEqual([]);
  });

  it("U8 the inventory table names every shared component used by two or more files", () => {
    const skill = read(".agents/skills/ui/SKILL.md");
    const table = skill.slice(skill.indexOf("## 2. Inventory"), skill.indexOf("## 3."));
    const missing: string[] = [];
    for (const f of OWNERS) {
      for (const name of exportsOf(text.get(f)!)) {
        if (!/^[A-Z][a-z]/.test(name) || INTERNAL.has(name)) continue;
        const callers = [...text].filter(([g, t]) => g !== f && new RegExp(`<${name}\\b`).test(t)).length;
        const listed = word(name).test(table) || (name.endsWith("Skeleton") && word(name.slice(0, -8)).test(table));
        if (callers >= 2 && !listed) missing.push(`${name} (${f}, ${callers} caller files)`);
      }
    }
    expect(missing, "add a row to the inventory table in .agents/skills/ui/SKILL.md").toEqual([]);
  });
});
