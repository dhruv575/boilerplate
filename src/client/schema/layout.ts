/**
 * Card geometry and a small layered auto-layout (no dependency): referenced tables sit left of
 * the tables that point at them (rank = longest foreign-key path to a root), cards in a rank are
 * grouped by domain, and tables with no edges at all go in a last column.
 */
import type { Domain, Snapshot, Table } from "./model";

/* Fixed row heights (px) that match the Tailwind classes in Canvas.tsx: h-10 header, h-6 columns, h-5 indexes, h-7 footer. */
// The root font is 15px, so rem-based Tailwind sizes are scaled by REM (h-6 = 1.5rem = 22.5px here).
const REM = typeof document === "undefined" ? 1 : Number.parseFloat(getComputedStyle(document.documentElement).fontSize) / 16 || 1;
export const CARD_W = 256 * REM;
export const HEADER = 40 * REM;
export const ROW = 24 * REM;
export const IX_ROW = 20 * REM;
export const FOOTER = 28 * REM;
const GAP_X = 140;
const GAP_Y = 40;

export type Pos = { x: number; y: number };

export const cardIndexes = (t: Table) => t.indexes.filter((i) => i.origin !== "pk");
export const cardHeight = (t: Table) => {
  const ix = cardIndexes(t).length;
  return 2 + HEADER + ROW * t.columns.length + (ix ? IX_ROW * ix + 8 * REM + 1 : 0) + FOOTER;
};
/** Vertical centre of column `i`, relative to the card's top. */
export const columnY = (i: number) => 1 + HEADER + ROW * i + ROW / 2;

const ORDER: Domain[] = ["auth", "catalog", "social", "system"];

/** `heights`: measured card heights (the Auto layout button passes the rendered ones); estimates otherwise. */
export function autoLayout(s: Snapshot, heights: Record<string, number> = {}): Record<string, Pos> {
  const parents = new Map<string, Set<string>>();
  for (const t of s.tables) {
    const p = new Set(t.fks.map((f) => f.table).filter((n) => n !== t.name));
    if (t.ftsSource) p.add(t.ftsSource);
    parents.set(t.name, p);
  }
  const linked = new Set<string>();
  for (const [n, p] of parents) if (p.size) [n, ...p].forEach((x) => linked.add(x));

  const rank = new Map<string, number>();
  const rankOf = (n: string, seen = new Set<string>()): number => {
    if (rank.has(n)) return rank.get(n)!;
    if (seen.has(n)) return 0;
    seen.add(n);
    const r = Math.max(-1, ...[...(parents.get(n) ?? [])].map((p) => rankOf(p, seen))) + 1;
    rank.set(n, r);
    return r;
  };
  const columns: Table[][] = [];
  const isolated: Table[] = [];
  for (const t of s.tables) {
    if (!linked.has(t.name)) isolated.push(t);
    else (columns[rankOf(t.name)] ??= []).push(t);
  }
  if (isolated.length) columns.push(isolated);

  const out: Record<string, Pos> = {};
  columns.forEach((col, c) => {
    col.sort((a, b) => ORDER.indexOf(a.domain) - ORDER.indexOf(b.domain) || a.name.localeCompare(b.name));
    let y = 0;
    for (const t of col) {
      out[t.name] = { x: c * (CARD_W + GAP_X), y };
      y += (heights[t.name] ?? cardHeight(t)) + GAP_Y;
    }
  });
  return out;
}

/** Bounding box of the placed cards. */
export function bounds(s: Snapshot, pos: Record<string, Pos>) {
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  for (const t of s.tables) {
    const p = pos[t.name];
    if (!p) continue;
    x0 = Math.min(x0, p.x);
    y0 = Math.min(y0, p.y);
    x1 = Math.max(x1, p.x + CARD_W);
    y1 = Math.max(y1, p.y + cardHeight(t));
  }
  return Number.isFinite(x0) ? { x0, y0, x1, y1 } : { x0: 0, y0: 0, x1: 1, y1: 1 };
}
