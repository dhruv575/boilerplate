/** File helpers for the skill tests: read sources without the Worker harness. */
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

export const read = (p: string) => readFileSync(p, "utf8");

export function files(dir: string, re: RegExp, out: string[] = []): string[] {
  for (const f of readdirSync(dir)) {
    const p = join(dir, f).replaceAll("\\", "/");
    if (statSync(p).isDirectory()) files(p, re, out);
    else if (re.test(p)) out.push(p);
  }
  return out;
}

/** Exported PascalCase components/hooks/helpers of a file. */
export function exportsOf(text: string): string[] {
  return [...text.matchAll(/^export\s+(?:const|function)\s+(\w+)/gm)].map((m) => m[1]!);
}
