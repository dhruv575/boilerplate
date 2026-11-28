/*
 * The design canvas token model (dev only, no DOM): which tokens the theme panel edits, how
 * they are validated, rendered as override CSS, and read from / written back to
 * src/client/styles/tokens.css. Shared by the panel, the Vite plugin's save endpoint
 * (scripts/canvas-plugin.ts) and the tests.
 */

export const COLOR_KEYS = ["bg", "fg", "muted", "surface", "line", "accent", "accent-fg"] as const;
export type ColorKey = (typeof COLOR_KEYS)[number];
export const COLOR_LABELS: Record<ColorKey, string> = {
  bg: "Background",
  fg: "Ink",
  muted: "Muted",
  surface: "Surface",
  line: "Hairline",
  accent: "Accent",
  "accent-fg": "Label on accent",
};

/** Font choices. `google` fonts are preview-only: saving one needs its stylesheet in index.html first. */
export const FONTS = {
  geist: { label: "Geist", stack: '"Geist", ui-sans-serif, system-ui, sans-serif' },
  "geist-mono": { label: "Geist Mono", stack: '"Geist Mono", ui-monospace, monospace' },
  system: { label: "System", stack: 'ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif' },
  serif: { label: "Serif", stack: 'ui-serif, Georgia, "Times New Roman", serif' },
  inter: { label: "Inter", stack: '"Inter", ui-sans-serif, system-ui, sans-serif', google: "Inter:wght@400;500;600" },
  fraunces: { label: "Fraunces", stack: '"Fraunces", ui-serif, Georgia, serif', google: "Fraunces:opsz,wght@9..144,400;9..144,500;9..144,600" },
} as const satisfies Record<string, { label: string; stack: string; google?: string }>;
export type FontKey = keyof typeof FONTS;
export const googleFontUrl = (f: FontKey) => {
  const g = (FONTS[f] as { google?: string }).google;
  return g ? `https://fonts.googleapis.com/css2?family=${g}&display=swap` : null;
};

export interface Tokens {
  light: Record<ColorKey, string>;
  dark: Record<ColorKey, string>;
  font: FontKey;
  /** Base radius in px (--radius); sm and lg follow it. */
  radius: number;
  /** Multiplies the Tailwind spacing step (--density). */
  density: number;
  /** Multiplies every text-N size (--type-scale). */
  typeScale: number;
}

export const LIMITS = { radius: [0, 24], density: [0.8, 1.25], typeScale: [0.85, 1.2] } as const;
const HEX = /^#[0-9a-f]{6}$/i;

export const radii = (r: number) => ({ sm: Math.round(r * 0.75), md: r, lg: Math.round(r * 1.25) });

/** Validate untrusted input (the save endpoint's request body). */
export function validateTokens(x: unknown, { forSave = false } = {}): { ok: true; value: Tokens } | { ok: false; error: string } {
  if (!x || typeof x !== "object") return { ok: false, error: "Expected a JSON object." };
  const t = x as Record<string, unknown>;
  const allowed = new Set(["light", "dark", "font", "radius", "density", "typeScale"]);
  for (const k of Object.keys(t)) if (!allowed.has(k)) return { ok: false, error: `Unknown field "${k}".` };
  const colors = (scheme: "light" | "dark") => {
    const c = t[scheme];
    if (!c || typeof c !== "object") return `${scheme} must be an object of colors.`;
    for (const k of Object.keys(c)) if (!(COLOR_KEYS as readonly string[]).includes(k)) return `Unknown color "${scheme}.${k}".`;
    for (const k of COLOR_KEYS) {
      const v = (c as Record<string, unknown>)[k];
      if (typeof v !== "string" || !HEX.test(v)) return `${scheme}.${k} must be a 6-digit hex color.`;
    }
    return null;
  };
  const err = colors("light") ?? colors("dark");
  if (err) return { ok: false, error: err };
  if (typeof t.font !== "string" || !(t.font in FONTS)) return { ok: false, error: `font must be one of ${Object.keys(FONTS).join(", ")}.` };
  if (forSave && googleFontUrl(t.font as FontKey))
    return { ok: false, error: `${FONTS[t.font as FontKey].label} is preview-only: add its stylesheet to index.html before saving it as the font.` };
  for (const k of ["radius", "density", "typeScale"] as const) {
    const v = t[k];
    const [lo, hi] = LIMITS[k];
    if (typeof v !== "number" || !Number.isFinite(v) || v < lo || v > hi) return { ok: false, error: `${k} must be a number from ${lo} to ${hi}.` };
  }
  const lower = (c: Record<ColorKey, string>) => Object.fromEntries(COLOR_KEYS.map((k) => [k, c[k].toLowerCase()])) as Record<ColorKey, string>;
  return {
    ok: true,
    value: {
      light: lower(t.light as Record<ColorKey, string>),
      dark: lower(t.dark as Record<ColorKey, string>),
      font: t.font as FontKey,
      radius: Math.round(t.radius as number),
      density: Math.round((t.density as number) * 100) / 100,
      typeScale: Math.round((t.typeScale as number) * 100) / 100,
    },
  };
}

/** Theme-independent variables. */
export function globalVars(t: Tokens): Record<string, string> {
  const r = radii(t.radius);
  return {
    "--font-family": FONTS[t.font].stack,
    "--radius-sm": `${r.sm}px`,
    "--radius": `${r.md}px`,
    "--radius-lg": `${r.lg}px`,
    "--density": String(t.density),
    "--type-scale": String(t.typeScale),
  };
}
const colorVars = (c: Record<ColorKey, string>) => Object.fromEntries(COLOR_KEYS.map((k) => [`--${k}`, c[k]]));
const block = (sel: string, vars: Record<string, string>, indent = "") =>
  `${indent}${sel} {\n${Object.entries(vars)
    .map(([k, v]) => `${indent}  ${k}: ${v};`)
    .join("\n")}\n${indent}}`;

/**
 * Override stylesheet with the same structure as tokens.css (light, forced dark, system dark).
 * `:root:root` outranks tokens.css without !important. Also what "Copy CSS" copies.
 */
export function toCss(t: Tokens, { boost = true } = {}): string {
  const r = boost ? ":root:root" : ":root";
  return [
    block(r, { ...globalVars(t), ...colorVars(t.light) }),
    block(`${r}[data-theme="dark"]`, colorVars(t.dark)),
    `@media (prefers-color-scheme: dark) {\n${block(`${r}:not([data-theme="light"])`, colorVars(t.dark), "  ")}\n}`,
  ].join("\n");
}

/* ---------- tokens.css read / write ---------- */

const SELECTORS = { light: "\n:root {", dark: '\n:root[data-theme="dark"] {', system: ':root:not([data-theme="light"]) {' } as const;

function range(css: string, sel: string): [number, number] {
  const start = css.indexOf(sel);
  if (start < 0) throw new Error(`tokens.css: block "${sel.trim()}" not found.`);
  const end = css.indexOf("}", start);
  return [start, end];
}
function readVar(css: string, sel: string, name: string): string | null {
  const [a, b] = range(css, sel);
  const m = new RegExp(`\\n\\s*${name}:\\s*([^;]+);`).exec(css.slice(a, b));
  return m ? m[1]!.trim() : null;
}
function writeVars(css: string, sel: string, vars: Record<string, string>): string {
  const [a, b] = range(css, sel);
  let body = css.slice(a, b);
  for (const [name, value] of Object.entries(vars)) {
    const re = new RegExp(`(\\n\\s*${name}:\\s*)[^;]+;`);
    if (!re.test(body)) throw new Error(`tokens.css: ${name} missing in "${sel.trim()}".`);
    body = body.replace(re, (_m, pre: string) => `${pre}${value};`);
  }
  return css.slice(0, a) + body + css.slice(b);
}

export function parseTokensCss(css: string): Tokens {
  const colors = (sel: string) => Object.fromEntries(COLOR_KEYS.map((k) => [k, (readVar(css, sel, `--${k}`) ?? "").toLowerCase()])) as Record<ColorKey, string>;
  const fam = readVar(css, SELECTORS.light, "--font-family");
  const font = (Object.keys(FONTS) as FontKey[]).find((k) => FONTS[k].stack === fam) ?? "geist";
  const num = (name: string, d: number) => {
    const v = Number.parseFloat(readVar(css, SELECTORS.light, name) ?? "");
    return Number.isFinite(v) ? v : d;
  };
  return {
    light: colors(SELECTORS.light),
    dark: colors(SELECTORS.dark),
    font,
    radius: num("--radius", 8),
    density: num("--density", 1),
    typeScale: num("--type-scale", 1),
  };
}

/** Rewrite only the edited declarations in tokens.css, keeping comments and everything else. */
export function writeTokensCss(css: string, t: Tokens): string {
  let out = writeVars(css, SELECTORS.light, { ...globalVars(t), ...colorVars(t.light) });
  out = writeVars(out, SELECTORS.dark, colorVars(t.dark));
  out = writeVars(out, SELECTORS.system, colorVars(t.dark));
  return out;
}
