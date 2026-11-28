/**
 * Schema canvas data model (dev only; never imported by production code). Produced by
 * scripts/lib/schema.ts from the real local D1 and shared with `bun run schema:docs`.
 */
export type Domain = "auth" | "catalog" | "social" | "system";

export const DOMAINS: Record<Domain, string> = {
  auth: "Better Auth",
  catalog: "Catalog",
  social: "Social",
  system: "System",
};

export type Column = { name: string; type: string; notNull: boolean; pk: number; dflt: string | null; addedIn: string | null };
export type Index = { name: string; unique: boolean; partial: boolean; origin: string; columns: string[]; sql: string | null; addedIn: string | null };
export type ForeignKey = { from: string; table: string; to: string; onDelete: string };
export type Trigger = { name: string; table: string; event: string; targets: { table: string; columns: string[] }[]; sql: string; addedIn: string | null };

export type Table = {
  name: string;
  kind: "table" | "fts";
  domain: Domain;
  sql: string;
  columns: Column[];
  indexes: Index[];
  fks: ForeignKey[];
  /** FTS tables: the table whose triggers keep it in sync. */
  ftsSource: string | null;
  createdIn: string | null;
  rows: number | null;
  /** Approximate stored bytes (sum of column lengths; D1 has no dbstat). */
  bytes: number | null;
};

export type Snapshot = { tables: Table[]; triggers: Trigger[] };

export type Plan = { id: number; detail: string }[];
export type ServerQuery = {
  file: string;
  line: number;
  sql: string;
  tables: string[];
  plan: Plan | null;
  planError: string | null;
  /** Full SCANs of large tables not covered by lint/query-allowlist.json. */
  scans: string[];
  /** From the last `bun run check:queries` run (rows read by the matching runtime statement). */
  measured: { endpoint: string; rowsRead: number; budget: number | null; endpointRows: number }[];
};

export type Migration = { file: string; snapshot: Snapshot };

export type SchemaPayload = {
  current: Snapshot;
  migrations: Migration[];
  queries: ServerQuery[];
  /** When the query report was generated (null: run `bun run check:queries`). */
  reportAt: string | null;
  /** Migration files the local D1 has not applied yet (run `bun run db:migrate`). */
  pending: string[];
};

/** Edges between tables: foreign keys (many-to-one) plus FTS links. */
export function fkEdges(s: Snapshot) {
  return s.tables.flatMap((t) => t.fks.map((fk) => ({ from: t.name, fromCol: fk.from, to: fk.table, toCol: fk.to, onDelete: fk.onDelete })));
}

const ident = (s: string) => s.replace(/\W/g, "_");
const mType = (s: string) => (s.trim() || "ANY").split(/[\s(]/)[0]!.toUpperCase();

/** Mermaid erDiagram of a snapshot. */
export function mermaid(s: Snapshot) {
  const out = ["erDiagram"];
  for (const t of s.tables) {
    out.push(`  ${ident(t.name)} {`);
    for (const c of t.columns) {
      const fk = t.fks.some((f) => f.from === c.name);
      const keys = [c.pk ? "PK" : "", fk ? "FK" : ""].filter(Boolean).join(",");
      out.push(`    ${mType(c.type)} ${ident(c.name)}${keys ? ` ${keys}` : ""}`);
    }
    out.push("  }");
  }
  for (const e of fkEdges(s)) {
    const t = s.tables.find((x) => x.name === e.from)!;
    const c = t.columns.find((x) => x.name === e.fromCol);
    // Child side: zero-or-more (o{) or one-or-more; parent: exactly one (||) when the FK is NOT NULL.
    out.push(`  ${ident(e.to)} ${c?.notNull || c?.pk ? "||" : "|o"}--o{ ${ident(e.from)} : "${e.fromCol}"`);
  }
  for (const t of s.tables) if (t.ftsSource) out.push(`  ${ident(t.ftsSource)} ||..|| ${ident(t.name)} : "fts"`);
  return out.join("\n");
}
