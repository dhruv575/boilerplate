/* WCAG 2.x contrast for the theme panel's warnings (dev only, pure). */
import type { ColorKey, Tokens } from "./tokens-model";

function luminance(hex: string): number {
  const n = Number.parseInt(hex.replace(/^#/, ""), 16);
  const ch = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * ch[0]! + 0.7152 * ch[1]! + 0.0722 * ch[2]!;
}

/** Contrast ratio of two hex colors; "white" is pure white. */
export function contrast(a: string, b: string): number {
  const lum = (c: string) => (c === "white" ? 1 : luminance(c));
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
  return Math.round(((x! + 0.05) / (y! + 0.05)) * 100) / 100;
}

/** Pairs checked per scheme: [text, background, label]. "white" is the label on accent buttons. */
const PAIRS: [ColorKey | "white", ColorKey, string][] = [
  ["fg", "bg", "Ink on background"],
  ["fg", "surface", "Ink on surface"],
  ["muted", "bg", "Muted on background"],
  ["accent", "bg", "Accent on background"],
  ["white", "accent", "Label on accent button"],
];

export interface ContrastCheck {
  scheme: "light" | "dark";
  label: string;
  ratio: number;
  pass: boolean;
}

/** AA for body text (4.5:1). */
export function contrastChecks(t: Tokens): ContrastCheck[] {
  return (["light", "dark"] as const).flatMap((scheme) =>
    PAIRS.map(([fg, bg, label]) => {
      const ratio = contrast(fg === "white" ? "white" : t[scheme][fg], t[scheme][bg]);
      return { scheme, label, ratio, pass: ratio >= 4.5 };
    }),
  );
}
