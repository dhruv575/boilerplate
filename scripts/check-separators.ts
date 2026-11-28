/**
 * Design rule: inline metadata is separated by a vertical bar (<Sep /> in the UI, " | " in
 * plain strings), never a middle dot or bullet. Fails `bun run check` if one sneaks back in.
 */
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

const BANNED = /[·•∙⋅]/;
const TEXT = /\.(tsx?|css|html|md|txt|json|svg|xml)$/;
const bad: string[] = [];

function walk(p: string): void {
  if (statSync(p).isDirectory()) {
    for (const f of readdirSync(p)) walk(join(p, f));
    return;
  }
  if (!TEXT.test(p)) return;
  const lines = readFileSync(p, "utf8").split("\n");
  for (const [i, line] of lines.entries()) {
    if (BANNED.test(line)) bad.push(`${p}:${i + 1}: ${line.trim().slice(0, 120)}`);
  }
}

for (const root of ["src", "public", "index.html"]) if (existsSync(root)) walk(root);

if (bad.length) {
  console.error(`Use a vertical bar (<Sep /> or " | ") instead of a dot separator:\n${bad.join("\n")}`);
  process.exit(1);
}
console.log("separators ok");
