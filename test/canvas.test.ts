/** Design canvas (dev only): token file round-trip, save validation, contrast, and the production 404. */
import { describe, expect, it } from "bun:test";
import { copyFileSync, mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { saveTokens } from "../scripts/canvas-plugin";
import { contrast, contrastChecks } from "../src/client/canvas/contrast";
import presets from "../src/client/canvas/presets.json";
import { parseTokensCss, type Tokens, toCss, validateTokens, writeTokensCss } from "../src/client/canvas/tokens-model";
import { call } from "./helpers";

const TOKENS = "src/client/styles/tokens.css";
const css = readFileSync(TOKENS, "utf8");
const PRESETS = presets as Record<string, { label: string; tokens: Tokens }>;

describe("design canvas tokens", () => {
  it("the Default preset matches tokens.css (keep them in sync)", () => {
    expect(parseTokensCss(css)).toEqual(PRESETS.default!.tokens);
  });

  it("every preset is valid", () => {
    for (const [id, p] of Object.entries(PRESETS)) expect(validateTokens(p.tokens).ok, id).toBe(true);
  });

  it("writes edited values back and reads them again, touching nothing else", () => {
    const next = writeTokensCss(css, PRESETS.warm!.tokens);
    expect(parseTokensCss(next)).toEqual(PRESETS.warm!.tokens);
    // Dark values land in both dark blocks (forced and system).
    expect(next.match(/--bg: #17120e;/g)?.length).toBe(2);
    // Comments, other tokens and the font faces survive.
    expect(next).toContain("--accent-subtle: #eff6ff;");
    expect(next).toContain('font-family: "Geist Mono";');
    expect(writeTokensCss(next, PRESETS.default!.tokens)).toBe(css);
  });

  it("validates save input: unknown fields, bad colors, out-of-range numbers, preview-only fonts", () => {
    const ok = PRESETS.default!.tokens;
    expect(validateTokens({ ...ok, extra: 1 }).ok).toBe(false);
    expect(validateTokens({ ...ok, light: { ...ok.light, bg: "red; } body { x" } }).ok).toBe(false);
    expect(validateTokens({ ...ok, radius: 999 }).ok).toBe(false);
    expect(validateTokens({ ...ok, font: "comic" }).ok).toBe(false);
    expect(validateTokens({ ...ok, font: "inter" }).ok).toBe(true);
    expect(validateTokens({ ...ok, font: "inter" }, { forSave: true }).ok).toBe(false);
  });

  it("the save endpoint only writes valid tokens to the given file", () => {
    const dir = mkdtempSync(join(tmpdir(), "canvas-"));
    const file = join(dir, "tokens.css");
    copyFileSync(TOKENS, file);
    expect(saveTokens("not json", file)[0]).toBe(422);
    expect(saveTokens(JSON.stringify({ ...PRESETS.default!.tokens, radius: -1 }), file)[0]).toBe(422);
    expect(readFileSync(file, "utf8")).toBe(css);
    const [status] = saveTokens(JSON.stringify(PRESETS.mono!.tokens), file);
    expect(status).toBe(200);
    expect(parseTokensCss(readFileSync(file, "utf8"))).toEqual(PRESETS.mono!.tokens);
  });

  it("override CSS covers light, forced dark and system dark", () => {
    const out = toCss(PRESETS.default!.tokens);
    expect(out).toContain(":root:root {");
    expect(out).toContain(':root:root[data-theme="dark"]');
    expect(out).toContain("@media (prefers-color-scheme: dark)");
  });

  it("contrast follows WCAG", () => {
    expect(contrast("#000000", "#ffffff")).toBe(21);
    expect(contrast("#777777", "#ffffff")).toBeCloseTo(4.48, 1);
  });

  it("every token pair passes AA (4.5:1) in light and dark, for tokens.css and every preset", () => {
    const sets = { "tokens.css": parseTokensCss(css), ...Object.fromEntries(Object.entries(PRESETS).map(([id, p]) => [id, p.tokens])) };
    for (const [id, t] of Object.entries(sets)) {
      const checks = contrastChecks(t);
      expect(new Set(checks.map((c) => c.scheme))).toEqual(new Set(["light", "dark"]));
      for (const c of checks) expect(c.ratio, `${id} ${c.scheme}: ${c.label}`).toBeGreaterThanOrEqual(4.5);
    }
  });
});

describe("design canvas in production", () => {
  it("the Worker 404s /canvas (the route only exists in the dev bundle)", async () => {
    for (const path of ["/canvas", "/canvas/components"]) expect((await call(path)).status).toBe(404);
  });
});
