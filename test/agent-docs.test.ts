import { describe, expect, test } from "bun:test";

import { checkLinks, checkSetupState, checkSkillsTable } from "../scripts/check-agent-docs";

describe("agent docs check", () => {
  test("setup state schema", () => {
    expect(checkSetupState('{ "phase": "not-started" }')).toEqual([]);
    expect(checkSetupState('{ "phase": "complete", "decisions": ["a"] }')).toEqual([]);
    expect(checkSetupState("{ nope")).toHaveLength(1);
    expect(checkSetupState('{ "phase": "later" }')).toHaveLength(1);
    expect(checkSetupState('{ "phase": "spec", "decisions": [1] }')).toHaveLength(1);
  });

  test("skills table lists every skill", () => {
    const md = "| Skill | Load when |\n| --- | --- |\n| `ui` | always |\n";
    expect(checkSkillsTable(md, ["ui"])).toEqual([]);
    expect(checkSkillsTable(md, ["ui", "seo"])).toHaveLength(1);
  });

  test("links and anchors resolve", () => {
    const files: Record<string, string> = { "docs/A.md": "# Title\n## Design canvas\n" };
    const exists = (p: string) => p in files;
    const read = (p: string) => files[p]!;
    expect(checkLinks("X.md", "[a](docs/A.md#design-canvas) [w](https://x.dev)", read, exists)).toEqual([]);
    expect(checkLinks("X.md", "[a](docs/A.md#nope)", read, exists)).toHaveLength(1);
    expect(checkLinks("X.md", "[a](missing.md)", read, exists)).toHaveLength(1);
    expect(checkLinks("X.md", "[s](docs/SPEC.md)", read, exists)).toEqual([]);
  });
});
