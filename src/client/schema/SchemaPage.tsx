/**
 * /schema — dev-only schema canvas (never in the production bundle: main.tsx registers the route
 * only when import.meta.env.DEV). Data comes from scripts/vite-schema-plugin.ts, which reads the
 * real local D1. See AGENTS.md "Schema canvas".
 */
import "./schema.css";
import { useQuery } from "@tanstack/react-query";
import type { CSSProperties } from "react";
import { useState } from "react";

import { Seo } from "../components/Seo";
import { Button, cx } from "../ui/primitives";
import { Canvas, type Selection, triggerLinks, type View } from "./Canvas";
import { Inspect } from "./Inspect";
import { autoLayout, bounds, type Pos } from "./layout";
import { DOMAINS, type Domain, fkEdges, mermaid, type SchemaPayload } from "./model";

const getJson = async <T,>(path: string) => {
  const res = await fetch(path);
  if (!res.ok) throw new Error(((await res.json()) as { error?: string }).error ?? res.statusText);
  return (await res.json()) as T;
};

export function SchemaPage() {
  const schema = useQuery<SchemaPayload>({ queryKey: ["schema"], queryFn: () => getJson("/__schema/schema"), staleTime: 0 });
  const saved = useQuery<Record<string, Pos>>({ queryKey: ["schema-layout"], queryFn: () => getJson("/__schema/layout"), staleTime: Infinity });

  return (
    <div className="fixed inset-0 flex flex-col bg-bg text-fg">
      <Seo title="Schema" path="/schema" index={false} />
      {schema.data && saved.data ? (
        <Loaded data={schema.data} saved={saved.data} />
      ) : (
        <p className="m-auto text-14 text-muted">{schema.error ? `Could not read the local D1: ${(schema.error as Error).message}` : "Reading the local D1"}</p>
      )}
    </div>
  );
}

function Loaded({ data, saved }: { data: SchemaPayload; saved: Record<string, Pos> }) {
  const [positions, setPositions] = useState<Record<string, Pos>>(() => ({ ...autoLayout(data.current), ...saved }));
  const [view, setView] = useState<View>(() => fitView(data, positions, window.innerWidth, window.innerHeight));
  const [selection, setSelection] = useState<Selection>(null);
  const [showTriggers, setShowTriggers] = useState(true);
  const [step, setStep] = useState<number | null>(null); // null = live database
  const [copied, setCopied] = useState(false);

  const live = step == null;
  const snapshot = live ? data.current : data.migrations[step]!.snapshot;
  const added = live ? null : data.migrations[step]!.file;

  const fit = () => setView(fitView(data, positions, window.innerWidth - (selection ? 416 : 0), window.innerHeight));
  const persist = (next: Record<string, Pos>) => {
    void fetch("/__schema/layout", { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify(next) });
  };
  const copyMermaid = async () => {
    await navigator.clipboard.writeText(mermaid(snapshot));
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1500);
  };

  const fkCount = fkEdges(snapshot).length;
  const domains = Object.keys(DOMAINS) as Domain[];

  return (
    <div className="relative flex min-h-0 flex-1">
      <Canvas
        snapshot={snapshot}
        positions={positions}
        view={view}
        onView={setView}
        onMove={(t, p) => setPositions((cur) => ({ ...cur, [t]: p }))}
        onMoveEnd={() => setPositions((cur) => (persist(cur), cur))}
        selection={selection}
        onSelect={setSelection}
        showTriggers={showTriggers}
        added={added}
        live={live}
      />
      {selection && <Inspect data={data} snapshot={snapshot} selection={selection} live={live} onSelect={setSelection} />}

      <header className="absolute top-3 right-3 left-3 flex w-fit flex-wrap items-center gap-2 rounded-lg border border-line bg-raised px-3 py-2">
        <h1 className="text-15 font-semibold tracking-n020">Schema</h1>
        <p className="text-12 text-muted num" data-schema-counts>
          {snapshot.tables.length} tables | {fkCount} foreign keys | {snapshot.triggers.length} triggers | {triggerLinks(snapshot).length} trigger links
        </p>
        <ul className="flex items-center gap-2.5 text-12 text-muted-strong" aria-label="Domains">
          {domains.map((d) => (
            <li key={d} className="flex items-center gap-1" style={{ "--tone": `var(--domain-${d})` } as CSSProperties}>
              <span className="size-2 rounded-full bg-(--tone)" aria-hidden="true" />
              {DOMAINS[d]}
            </li>
          ))}
        </ul>
        <div className="flex gap-1">
          <Button size="sm" variant="ghost" onClick={fit}>
            Fit
          </Button>
          <Button
            size="sm"
            variant="ghost"
            onClick={() => {
              // Measured heights (unscaled): rendered card height / zoom.
              const heights = Object.fromEntries(
                [...document.querySelectorAll<HTMLElement>("[data-table]")].map((el) => [el.dataset.table!, el.getBoundingClientRect().height / view.s]),
              );
              const next = autoLayout(data.current, heights);
              setPositions(next);
              persist(next);
            }}
          >
            Auto layout
          </Button>
          <Button size="sm" variant="ghost" aria-pressed={showTriggers} onClick={() => setShowTriggers((v) => !v)}>
            {showTriggers ? "Hide triggers" : "Show triggers"}
          </Button>
          <Button size="sm" variant="secondary" onClick={copyMermaid}>
            {copied ? "Copied" : "Copy Mermaid ERD"}
          </Button>
        </div>
      </header>

      {data.pending.length > 0 && (
        <p className="absolute top-20 left-3 rounded-lg border border-danger bg-raised px-3 py-2 text-13 text-danger" role="status">
          The local D1 is missing {data.pending.join(", ")}. Run bun run db:migrate.
        </p>
      )}

      <nav
        aria-label="Migration timeline"
        className="absolute right-3 bottom-3 left-3 flex w-fit items-center gap-1 overflow-x-auto rounded-lg border border-line bg-raised p-1.5"
      >
        <Button
          size="sm"
          variant="ghost"
          aria-label="Previous migration"
          disabled={step === 0}
          onClick={() => setStep((s) => (s == null ? data.migrations.length - 1 : Math.max(0, s - 1)))}
        >
          Back
        </Button>
        {data.migrations.map((m, i) => (
          <Button key={m.file} size="sm" variant={step === i ? "primary" : "ghost"} aria-pressed={step === i} onClick={() => setStep(i)}>
            {m.file.replace(/\.sql$/, "")}
          </Button>
        ))}
        <Button size="sm" variant={live ? "primary" : "ghost"} aria-pressed={live} onClick={() => setStep(null)}>
          Live database
        </Button>
        <Button
          size="sm"
          variant="ghost"
          aria-label="Next migration"
          disabled={live}
          onClick={() => setStep((s) => (s == null || s >= data.migrations.length - 1 ? null : s + 1))}
        >
          Next
        </Button>
        <span className={cx("px-2 text-12 whitespace-nowrap", live ? "text-muted" : "text-new")}>
          {live ? "Live local D1" : "Amber: added in this migration"}
        </span>
      </nav>
    </div>
  );
}

/** Scale and centre the whole diagram in a w x h viewport (below the toolbar, above the timeline). */
function fitView(data: SchemaPayload, positions: Record<string, Pos>, w: number, h: number): View {
  const b = bounds(data.current, positions);
  const s = Math.min(1, (w - 80) / (b.x1 - b.x0), (h - 160) / (b.y1 - b.y0));
  return { s, tx: (w - (b.x1 - b.x0) * s) / 2 - b.x0 * s, ty: 72 + (h - 160 - (b.y1 - b.y0) * s) / 2 - b.y0 * s };
}
