/**
 * The pannable, zoomable ERD: table cards (HTML) over an SVG edge layer, both inside one
 * transformed plane. Drag a card header to move it; drag the background to pan; wheel or +/- to zoom.
 */
import type { CSSProperties, KeyboardEvent, PointerEvent as ReactPointerEvent } from "react";
import { useEffect, useRef } from "react";

import { buttonClass, cx } from "../ui/primitives";
import { CARD_W, cardIndexes, columnY, HEADER, type Pos } from "./layout";
import type { Snapshot, Table } from "./model";
import { fkEdges } from "./model";

export type View = { tx: number; ty: number; s: number };
export type Selection = { table: string; column: string | null } | null;

const fmt = (n: number) => n.toLocaleString("en-US");
export const bytes = (n: number) => (n < 1024 ? `${n} B` : n < 1024 ** 2 ? `${(n / 1024).toFixed(1)} KB` : `${(n / 1024 ** 2).toFixed(1)} MB`);

type Props = {
  snapshot: Snapshot;
  positions: Record<string, Pos>;
  view: View;
  onView: (v: View | ((v: View) => View)) => void;
  onMove: (table: string, p: Pos) => void;
  onMoveEnd: () => void;
  selection: Selection;
  onSelect: (s: Selection) => void;
  showTriggers: boolean;
  /** Timeline step: highlight what this migration added. */
  added: string | null;
  live: boolean;
};

export function Canvas({ snapshot, positions, view, onView, onMove, onMoveEnd, selection, onSelect, showTriggers, added, live }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const drag = useRef<{ kind: "pan" | "card"; table?: string; x: number; y: number; ox: number; oy: number; moved: boolean } | null>(null);
  const wasDrag = useRef(false);
  const viewRef = useRef(view);
  useEffect(() => {
    viewRef.current = view;
  });

  // Wheel zoom around the cursor (a native listener: React's onWheel is passive and can't preventDefault).
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const wheel = (e: WheelEvent) => {
      e.preventDefault();
      const r = el.getBoundingClientRect();
      const mx = e.clientX - r.left;
      const my = e.clientY - r.top;
      onView((v) => {
        const s = Math.min(2, Math.max(0.2, v.s * Math.exp(-e.deltaY * 0.0015)));
        return { s, tx: mx - ((mx - v.tx) * s) / v.s, ty: my - ((my - v.ty) * s) / v.s };
      });
    };
    el.addEventListener("wheel", wheel, { passive: false });
    return () => el.removeEventListener("wheel", wheel);
  }, [onView]);

  const down = (e: ReactPointerEvent, table?: string) => {
    if (e.button !== 0) return;
    e.stopPropagation();
    (e.currentTarget as Element).setPointerCapture(e.pointerId);
    const p = table ? positions[table]! : { x: viewRef.current.tx, y: viewRef.current.ty };
    drag.current = { kind: table ? "card" : "pan", table, x: e.clientX, y: e.clientY, ox: p.x, oy: p.y, moved: false };
  };
  const move = (e: ReactPointerEvent) => {
    const d = drag.current;
    if (!d) return;
    const dx = e.clientX - d.x;
    const dy = e.clientY - d.y;
    if (Math.abs(dx) + Math.abs(dy) > 3) d.moved = true;
    if (d.kind === "pan") onView((v) => ({ ...v, tx: d.ox + dx, ty: d.oy + dy }));
    else onMove(d.table!, { x: d.ox + dx / viewRef.current.s, y: d.oy + dy / viewRef.current.s });
  };
  const up = () => {
    const d = drag.current;
    drag.current = null;
    wasDrag.current = !!d?.moved;
    if (d?.kind === "card" && d.moved) onMoveEnd();
    if (d?.kind === "pan" && !d.moved) onSelect(null);
  };
  /** A click that ended a drag is not a selection. */
  const clicked = (s: Selection) => {
    if (wasDrag.current) {
      wasDrag.current = false;
      return;
    }
    onSelect(s);
  };

  const key = (e: KeyboardEvent) => {
    const step = 60;
    const pan: Record<string, [number, number]> = { ArrowLeft: [step, 0], ArrowRight: [-step, 0], ArrowUp: [0, step], ArrowDown: [0, -step] };
    if (pan[e.key]) {
      e.preventDefault();
      const [dx, dy] = pan[e.key]!;
      onView((v) => ({ ...v, tx: v.tx + dx, ty: v.ty + dy }));
    } else if (e.key === "+" || e.key === "=" || e.key === "-") {
      onView((v) => ({ ...v, s: Math.min(2, Math.max(0.2, v.s * (e.key === "-" ? 0.85 : 1.18))) }));
    } else if (e.key === "Escape") onSelect(null);
  };

  const byName = new Map(snapshot.tables.map((t) => [t.name, t]));
  const sel = selection?.table ?? null;
  const fks = fkEdges(snapshot).filter((e) => positions[e.from] && positions[e.to]);
  // Edges that land on the same target port fan out (spread ends and bends) instead of overlapping.
  const portCount = new Map<string, number>();
  const lane = fks.map((e) => {
    const k = `${e.to}.${e.toCol}`;
    const i = portCount.get(k) ?? 0;
    portCount.set(k, i + 1);
    return { k, i };
  });

  return (
    /* oxlint-disable jsx-a11y/no-noninteractive-element-interactions, jsx-a11y/no-noninteractive-tabindex -- the canvas is a pan/zoom widget with its own keyboard map (arrows, +/-, Escape) */
    <div
      ref={ref}
      role="application"
      aria-label="Schema diagram. Drag to pan, wheel or plus and minus to zoom, arrow keys to move."
      tabIndex={0}
      data-schema-canvas
      className="relative min-w-0 flex-1 cursor-grab overflow-hidden bg-bg outline-none active:cursor-grabbing"
      onPointerDown={(e) => down(e)}
      onPointerMove={move}
      onPointerUp={up}
      onKeyDown={key}
    >
      {/* oxlint-enable jsx-a11y/no-noninteractive-element-interactions, jsx-a11y/no-noninteractive-tabindex */}
      <div
        className="absolute top-0 left-0 origin-top-left translate-x-(--tx) translate-y-(--ty) scale-(--s)"
        style={{ "--tx": `${view.tx}px`, "--ty": `${view.ty}px`, "--s": String(view.s) } as CSSProperties}
      >
        <svg className="absolute top-0 left-0 size-px overflow-visible" aria-hidden="true">
          {fks.map((e, n) => {
            const from = byName.get(e.from)!;
            const to = byName.get(e.to)!;
            const a = positions[e.from]!;
            const b = positions[e.to]!;
            const ci = Math.max(
              0,
              from.columns.findIndex((c) => c.name === e.fromCol),
            );
            const pi = Math.max(
              0,
              to.columns.findIndex((c) => c.name === e.toCol),
            );
            // Nearest sides: facing sides when the cards are apart, both right sides when they share a column.
            const ac = a.x + CARD_W / 2;
            const bc = b.x + CARD_W / 2;
            const stacked = Math.abs(ac - bc) < CARD_W;
            const leftward = !stacked && ac > bc;
            const x0 = leftward ? a.x : a.x + CARD_W;
            const x1 = stacked || leftward ? b.x + CARD_W : b.x;
            const total = portCount.get(lane[n]!.k)!;
            const off = lane[n]!.i - (total - 1) / 2;
            const y0 = a.y + columnY(ci);
            const y1 = b.y + columnY(pi) + off * 3;
            const dir = leftward ? -1 : 1;
            const dir1 = stacked ? -1 : dir; // direction the edge travels when it reaches the target
            const dx = Math.max(60, Math.abs(x1 - x0) / 2) + Math.abs(off) * 18;
            const d = stacked
              ? `M${x0} ${y0} C${x0 + dx + 40} ${y0} ${x1 + dx + 40} ${y1} ${x1} ${y1}`
              : `M${x0} ${y0} C${x0 + dir * dx} ${y0} ${x1 - dir * dx} ${y1} ${x1} ${y1}`;
            const hot = sel === e.from || sel === e.to;
            const isNew = added != null && from.columns[ci]?.addedIn === added;
            return (
              <g
                key={`${e.from}.${e.fromCol}`}
                data-edge="fk"
                className={cx("fill-none", hot ? "stroke-accent" : isNew ? "stroke-new" : "stroke-line-strong")}
                strokeWidth={hot ? 2 : 1.4}
              >
                <title>{`${e.from}.${e.fromCol} -> ${e.to}.${e.toCol} (many to one, on delete ${e.onDelete.toLowerCase()})`}</title>
                <path d={d} />
                {/* Many (crow's foot) at the child column, one (two bars) at the referenced key. */}
                <path d={`M${x0 + dir * 12} ${y0} L${x0} ${y0 - 6} M${x0 + dir * 12} ${y0} L${x0} ${y0} M${x0 + dir * 12} ${y0} L${x0} ${y0 + 6}`} />
                <path d={`M${x1 - dir1 * 8} ${y1 - 6} V${y1 + 6} M${x1 - dir1 * 13} ${y1 - 6} V${y1 + 6}`} />
              </g>
            );
          })}
          {showTriggers &&
            triggerLinks(snapshot).map((l) => {
              const a = positions[l.from];
              const b = positions[l.to];
              if (!a || !b) return null;
              const g = geometry(a, b);
              const hot = sel === l.from || sel === l.to;
              const isNew = added != null && l.addedIn.includes(added);
              return (
                <path
                  key={`${l.from}>${l.to}`}
                  data-edge={l.fts ? "fts" : "trigger"}
                  d={g.d}
                  className={cx("fill-none", hot ? "stroke-accent" : isNew ? "stroke-new" : "stroke-muted")}
                  strokeWidth={hot ? 1.8 : 1.2}
                  strokeDasharray={l.fts ? "2 4" : "6 5"}
                />
              );
            })}
        </svg>

        {showTriggers &&
          triggerLinks(snapshot).map((l) => {
            // Notes only for the selected table's triggers (or every note when nothing is selected and zoomed in).
            if (sel ? sel !== l.from && sel !== l.to : view.s < 0.8) return null;
            const a = positions[l.from];
            const b = positions[l.to];
            if (!a || !b) return null;
            const g = geometry(a, b);
            return (
              <div
                key={`${l.from}>${l.to}`}
                data-trigger-note
                className={cx(
                  "absolute top-(--y) left-(--x) max-w-56 -translate-1/2 rounded-md border bg-raised px-2 py-1 text-11 leading-130 text-muted-strong",
                  sel === l.from || sel === l.to ? "border-accent" : "border-line",
                )}
                style={{ "--x": `${g.mx}px`, "--y": `${g.my}px` } as CSSProperties}
              >
                <span className="font-medium text-fg">{l.fts ? "FTS5 sync" : "Trigger"}</span> {l.label}
              </div>
            );
          })}

        {snapshot.tables.map((t) =>
          positions[t.name] ? (
            <Card
              key={t.name}
              table={t}
              pos={positions[t.name]!}
              selection={selection}
              added={added}
              live={live}
              onDown={(e) => down(e, t.name)}
              onSelect={clicked}
            />
          ) : null,
        )}
      </div>
    </div>
  );
}

function geometry(a: Pos, b: Pos) {
  const ax = a.x + CARD_W / 2;
  const bx = b.x + CARD_W / 2;
  const leftward = ax > bx;
  const x0 = Math.abs(ax - bx) < CARD_W ? ax : leftward ? a.x : a.x + CARD_W;
  const x1 = Math.abs(ax - bx) < CARD_W ? bx : leftward ? b.x + CARD_W : b.x;
  const y0 = a.y + HEADER / 2;
  const y1 = b.y + HEADER / 2;
  const dx = Math.max(60, Math.abs(x1 - x0) / 2);
  const same = Math.abs(ax - bx) < CARD_W;
  const d = same
    ? `M${x0} ${y0} C${x0 + 180} ${y0} ${x1 + 180} ${y1} ${x1} ${y1}`
    : `M${x0} ${y0} C${x0 + (leftward ? -dx : dx)} ${y0} ${x1 + (leftward ? dx : -dx)} ${y1} ${x1} ${y1}`;
  return { d, mx: same ? x0 + 135 : (x0 + x1) / 2, my: (y0 + y1) / 2 };
}

/** Trigger effects aggregated per (table -> other table): "insert, delete: rating_count, rating_sum". */
export function triggerLinks(s: Snapshot) {
  const fts = new Set(s.tables.filter((t) => t.kind === "fts").map((t) => t.name));
  const map = new Map<string, { from: string; to: string; events: Set<string>; cols: Set<string>; names: string[]; addedIn: string[] }>();
  for (const tr of s.triggers)
    for (const tg of tr.targets) {
      if (tg.table === tr.table) continue;
      const k = `${tr.table}>${tg.table}`;
      const l = map.get(k) ?? { from: tr.table, to: tg.table, events: new Set(), cols: new Set(), names: [], addedIn: [] };
      l.events.add(tr.event.replace(/^after /, "").replace(/ of .*/, ""));
      if (!fts.has(tg.table)) for (const c of tg.columns) l.cols.add(c);
      l.names.push(tr.name);
      if (tr.addedIn) l.addedIn.push(tr.addedIn);
      map.set(k, l);
    }
  return [...map.values()].map((l) => ({
    ...l,
    fts: fts.has(l.to),
    label: `${l.from} ${[...l.events].join(", ")} -> ${l.to}${l.cols.size ? ` (${[...l.cols].join(", ")})` : ""}`,
  }));
}

function Card({
  table: t,
  pos,
  selection,
  added,
  live,
  onDown,
  onSelect,
}: {
  table: Table;
  pos: Pos;
  selection: Selection;
  added: string | null;
  live: boolean;
  onDown: (e: ReactPointerEvent) => void;
  onSelect: (s: Selection) => void;
}) {
  const selected = selection?.table === t.name;
  const isNew = added != null && t.createdIn === added;
  const changed = added != null && !isNew && (t.columns.some((c) => c.addedIn === added) || t.indexes.some((i) => i.addedIn === added));
  const fkCols = new Set(t.fks.map((f) => f.from));
  const ix = cardIndexes(t);
  return (
    <div
      data-table={t.name}
      className={cx(
        "absolute top-(--y) left-(--x) w-64 rounded-lg border bg-raised text-12",
        selected ? "border-accent" : isNew || changed ? "border-new" : "border-line-strong",
      )}
      style={{ "--x": `${pos.x}px`, "--y": `${pos.y}px`, "--tone": `var(--domain-${t.domain})` } as CSSProperties}
    >
      <button
        type="button"
        className={buttonClass("ghost", "inline", "h-10 w-full cursor-move justify-start gap-2 rounded-none border-b border-line px-3 text-fg")}
        onPointerDown={onDown}
        onClick={() => onSelect({ table: t.name, column: null })}
        aria-pressed={selected}
        aria-label={`${t.name} table`}
      >
        <span className="size-2.5 shrink-0 rounded-full bg-(--tone)" aria-hidden="true" />
        <span className="truncate text-13 font-semibold">{t.name}</span>
        {t.kind === "fts" && <span className="rounded-sm border border-line px-1 text-11 text-muted">FTS5</span>}
        {isNew && <span className="text-11 font-medium text-new">New</span>}
        {changed && <span className="text-11 font-medium text-new">Changed</span>}
      </button>
      <ul>
        {t.columns.map((c) => {
          const on = selected && selection?.column === c.name;
          return (
            <li key={c.name}>
              <button
                type="button"
                className={buttonClass(
                  "ghost",
                  "inline",
                  cx(
                    "h-6 min-h-0 w-full md:min-h-0 justify-start gap-1.5 rounded-none px-3 font-mono text-12",
                    on && "bg-surface",
                    c.addedIn === added && added && "text-new",
                  ),
                )}
                onPointerDown={(e) => e.stopPropagation()}
                onClick={() => onSelect({ table: t.name, column: c.name })}
              >
                <span className={cx("truncate", c.pk ? "font-semibold text-fg" : "text-fg")}>{c.name}</span>
                <span className="truncate text-muted">{c.type.toLowerCase() || "any"}</span>
                <span className="ml-auto flex shrink-0 gap-1 font-sans text-11">
                  {c.pk > 0 && <Badge>PK</Badge>}
                  {fkCols.has(c.name) && <Badge>FK</Badge>}
                  {c.notNull && !c.pk && <Badge>NN</Badge>}
                  {c.dflt != null && <Badge title={`Default ${c.dflt}`}>DF</Badge>}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
      {ix.length > 0 && (
        <ul className="border-t border-line py-1" aria-label="Indexes">
          {ix.map((i) => (
            <li key={i.name} className={cx("flex h-5 items-center gap-1.5 px-3 text-11 text-muted", added && i.addedIn === added && "text-new")}>
              <span className="truncate font-mono">{i.name}</span>
              <span className="ml-auto shrink-0 truncate">
                {i.unique ? "unique " : ""}
                {i.partial ? "partial " : ""}({i.columns.join(", ")})
              </span>
            </li>
          ))}
        </ul>
      )}
      <div className="flex h-7 items-center gap-1 border-t border-line px-3 text-11 text-muted">
        {live && t.rows != null ? (
          <span className="num">
            {fmt(t.rows)} {t.rows === 1 ? "row" : "rows"}
            {t.bytes != null && ` | ~${bytes(t.bytes)}`}
          </span>
        ) : (
          <span>{t.createdIn ?? ""}</span>
        )}
      </div>
    </div>
  );
}

function Badge({ children, title }: { children: string; title?: string }) {
  return (
    <span title={title} className="rounded-sm border border-line px-1 leading-130 text-muted-strong">
      {children}
    </span>
  );
}
