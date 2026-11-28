/** Inspect panel: the selected table (or column) with its indexes, keys, triggers, sample rows and the server queries that touch it. */
import { useQuery } from "@tanstack/react-query";
import type { ReactNode } from "react";

import { Button, buttonClass, cx } from "../ui/primitives";
import { bytes, type Selection, triggerLinks } from "./Canvas";
import { DOMAINS, type SchemaPayload, type ServerQuery, type Snapshot } from "./model";

type Rows = { columns: string[]; rows: Record<string, unknown>[] };

const usesColumn = (q: ServerQuery, col: string) => new RegExp(`(^|[^\\w])("?${col.replace(/\W/g, "")}"?)([^\\w]|$)`).test(q.sql);

export function Inspect({
  data,
  snapshot,
  selection,
  live,
  onSelect,
}: {
  data: SchemaPayload;
  snapshot: Snapshot;
  selection: NonNullable<Selection>;
  live: boolean;
  onSelect: (s: Selection) => void;
}) {
  const t = snapshot.tables.find((x) => x.name === selection.table);
  const rows = useQuery<Rows>({
    queryKey: ["schema-rows", selection.table],
    queryFn: async () => (await fetch(`/__schema/rows?table=${encodeURIComponent(selection.table)}`)).json() as Promise<Rows>,
    enabled: live && !!t,
  });
  if (!t)
    return (
      <Panel title={selection.table} onClose={() => onSelect(null)}>
        <p className="text-13 text-muted">Not created yet at this migration.</p>
      </Panel>
    );

  const col = selection.column ? t.columns.find((c) => c.name === selection.column) : null;
  const queries = data.queries.filter((q) => q.tables.includes(t.name) && (!col || usesColumn(q, col.name)));
  const indexes = t.indexes.filter((i) => !col || i.columns.includes(col.name));
  const incoming = snapshot.tables.flatMap((o) => o.fks.filter((f) => f.table === t.name && (!col || f.to === col.name)).map((f) => ({ ...f, child: o.name })));
  const outgoing = t.fks.filter((f) => !col || f.from === col.name);
  const triggers = snapshot.triggers.filter(
    (tr) => tr.table === t.name || tr.targets.some((g) => g.table === t.name && (!col || g.columns.includes(col.name))),
  );
  const links = triggerLinks(snapshot).filter((l) => l.from === t.name || l.to === t.name);

  return (
    <Panel title={col ? `${t.name}.${col.name}` : t.name} onClose={() => onSelect(null)}>
      <p className="text-13 text-muted">
        {DOMAINS[t.domain]} | {t.kind === "fts" ? "FTS5 virtual table" : "table"} | created in {t.createdIn ?? "?"}
        {live && t.rows != null && ` | ${t.rows.toLocaleString("en-US")} rows`}
        {live && t.bytes != null && ` | ~${bytes(t.bytes)}`}
      </p>
      {t.ftsSource && <p className="text-13 text-muted-strong">Full-text index over {t.ftsSource}, kept in sync by its triggers.</p>}
      {col && (
        <p className="text-13">
          <span className="font-mono">{col.type || "any"}</span>
          {col.pk > 0 && " | primary key"}
          {col.notNull && " | not null"}
          {col.dflt != null && ` | default ${col.dflt}`} | added in {col.addedIn ?? "?"}
        </p>
      )}

      {!col && (
        <Section title="Columns">
          <ul className="grid gap-0.5">
            {t.columns.map((c) => (
              <li key={c.name}>
                <button
                  type="button"
                  className={buttonClass("ghost", "inline", "w-full justify-start gap-2 font-mono")}
                  onClick={() => onSelect({ table: t.name, column: c.name })}
                >
                  <span className="text-fg">{c.name}</span>
                  <span className="text-muted">{c.type.toLowerCase() || "any"}</span>
                  <span className="ml-auto font-sans text-11 text-muted">{c.addedIn}</span>
                </button>
              </li>
            ))}
          </ul>
        </Section>
      )}

      <Section title={col ? "Indexes using it" : "Indexes"} empty={indexes.length ? null : "None."}>
        <ul className="grid gap-1.5">
          {indexes.map((i) => (
            <li key={i.name} className="text-12">
              <span className="font-mono text-fg">{i.name}</span>
              <span className="text-muted">
                {" "}
                ({i.columns.join(", ")}){i.unique ? " unique" : ""}
                {i.partial ? " partial" : ""} | {i.origin === "pk" ? "primary key" : i.origin === "u" ? "UNIQUE constraint" : (i.addedIn ?? "")}
              </span>
            </li>
          ))}
        </ul>
      </Section>

      <Section title="Foreign keys" empty={outgoing.length + incoming.length ? null : "None."}>
        <ul className="grid gap-1 font-mono text-12">
          {outgoing.map((f) => (
            <li key={`o${f.from}`}>
              {t.name}.{f.from} {"->"} {f.table}.{f.to} <span className="font-sans text-muted">(many to one, on delete {f.onDelete.toLowerCase()})</span>
            </li>
          ))}
          {incoming.map((f) => (
            <li key={`i${f.child}${f.from}`}>
              {f.child}.{f.from} {"->"} {t.name}.{f.to} <span className="font-sans text-muted">(one to many)</span>
            </li>
          ))}
        </ul>
      </Section>

      <Section title="Triggers" empty={triggers.length ? null : "None."}>
        <ul className="grid gap-2 text-12">
          {triggers.map((tr) => (
            <li key={tr.name}>
              <span className="font-mono text-fg">{tr.name}</span>
              <span className="text-muted">
                {" "}
                {tr.event} on {tr.table} {"->"} {tr.targets.map((g) => `${g.table}${g.columns.length ? ` (${g.columns.join(", ")})` : ""}`).join("; ")}
              </span>
            </li>
          ))}
        </ul>
        {links.length > 0 && !col && <p className="mt-2 text-12 text-muted">Shown on the canvas as dashed edges with notes.</p>}
      </Section>

      {live && !col && (
        <Section title="Sample rows (first 20, read-only)">
          {rows.data ? (
            rows.data.rows.length ? (
              <div className="max-h-72 overflow-auto rounded-md border border-line">
                <table className="text-11">
                  <thead className="sticky top-0 bg-surface">
                    <tr>
                      {rows.data.columns.map((c) => (
                        <th key={c} scope="col" className="px-2 py-1 text-left font-medium whitespace-nowrap">
                          {c}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {rows.data.rows.map((r) => (
                      <tr key={JSON.stringify(r)} className="border-t border-line">
                        {rows.data.columns.map((c) => (
                          <td key={c} className="max-w-48 truncate px-2 py-1 font-mono whitespace-nowrap">
                            {r[c] == null ? <span className="text-muted">null</span> : String(r[c])}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="text-13 text-muted">The table is empty.</p>
            )
          ) : (
            <p className="text-13 text-muted">{rows.isError ? "Could not read rows." : "Reading rows"}</p>
          )}
        </Section>
      )}

      {live && (
        <Section
          title={`Server queries (${queries.length})`}
          empty={queries.length ? null : col ? "No server query mentions this column." : "No server query touches this table."}
        >
          {!data.reportAt && <p className="mb-2 text-12 text-muted">Rows read appear after `bun run check:queries`.</p>}
          <ul className="grid gap-3" data-queries>
            {queries.map((q) => (
              <li key={`${q.file}:${q.line}`} className={cx("rounded-md border p-2", q.scans.length ? "border-danger" : "border-line")} data-query>
                <p className="font-mono text-11 text-muted-strong">
                  {q.file}:{q.line}
                </p>
                <pre className="mt-1 max-h-32 overflow-auto font-mono text-11 leading-145 whitespace-pre-wrap text-fg">{q.sql}</pre>
                {q.plan && (
                  <ul className="mt-1.5 grid gap-0.5 font-mono text-11" aria-label="Query plan">
                    {q.plan.map((p) => (
                      <li key={p.id} className={p.detail.startsWith("SCAN ") ? "text-danger" : p.detail.startsWith("SEARCH ") ? "text-success" : "text-muted"}>
                        {p.detail}
                      </li>
                    ))}
                  </ul>
                )}
                {q.planError && <p className="mt-1 text-11 text-muted">{q.planError}</p>}
                {q.scans.length > 0 && <p className="mt-1 text-11 font-medium text-danger">Full scan of a large table (optimizing-queries Q3).</p>}
                {q.measured.map((m) => (
                  <p key={m.endpoint} className="mt-1 text-11 text-muted">
                    {m.endpoint}: {m.rowsRead.toLocaleString("en-US")} rows read
                    {m.budget != null && ` | endpoint ${m.endpointRows.toLocaleString("en-US")} / ${m.budget.toLocaleString("en-US")} budget`}
                  </p>
                ))}
              </li>
            ))}
          </ul>
        </Section>
      )}
    </Panel>
  );
}

function Panel({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  return (
    <aside aria-label="Inspect" className="flex w-104 shrink-0 flex-col border-l border-line bg-bg">
      <div className="flex h-12 items-center gap-2 border-b border-line px-4">
        <h2 className="truncate font-mono text-14 font-semibold">{title}</h2>
        <Button variant="quiet" size="sm" className="ml-auto" onClick={onClose}>
          Close
        </Button>
      </div>
      <div className="grid content-start gap-4 overflow-y-auto p-4">{children}</div>
    </aside>
  );
}

function Section({ title, empty = null, children }: { title: string; empty?: string | null; children: ReactNode }) {
  return (
    <section>
      <h3 className="mb-1.5 text-13 font-semibold">{title}</h3>
      {empty ? <p className="text-13 text-muted">{empty}</p> : children}
    </section>
  );
}
