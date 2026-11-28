/*
 * The component sheet (dev only, /canvas/components): every registry entry in all its
 * variants and forced states. Rendered inside a board frame so theme edits apply to it.
 */
import { useLayoutEffect } from "react";

import { SkeletonTheme } from "../ui/skeleton";
import { Toaster } from "../ui/Toaster";
import { forcePseudoStates } from "./pseudo";
import { COUNTS, type Entry, REGISTRY } from "./registry";

function EntryCard({ e }: { e: Entry }) {
  return (
    <section aria-labelledby={`c-${e.name}`} data-component={e.name} className="border-b border-line py-6">
      <h3 id={`c-${e.name}`} className="text-17 font-semibold tracking-n020">
        {e.name} <span className="text-13 font-normal text-muted">{e.file}</span>
      </h3>
      {"skip" in e ? (
        <p className="mt-2 text-14 text-muted">{e.skip}</p>
      ) : (
        <div className="mt-4 grid gap-5">
          {e.variants.map((v) => (
            <div key={v.label} className="grid gap-2">
              <p className="text-12_5 text-muted">
                {v.label}
                {v.pseudo && ` (forced ${v.pseudo})`}
              </p>
              <div data-pseudo={v.pseudo} className="min-w-0">
                {v.render()}
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

export function ComponentSheet() {
  // Build the forced-state stylesheet once the app's styles are in the document.
  useLayoutEffect(() => forcePseudoStates(), []);
  const groups = [
    { id: "ui", title: "Primitives (src/client/ui)" },
    { id: "components", title: "App components (src/client/components)" },
  ] as const;
  return (
    <SkeletonTheme>
      <main className="mx-auto max-w-shell-760 bg-bg px-gutter py-10 text-fg">
        <h1 className="text-28 font-semibold tracking-n040">Components</h1>
        <p className="mt-1 text-14 text-muted">
          {COUNTS.components} components, {COUNTS.variants} variants and states
        </p>
        {groups.map((g) => (
          <section key={g.id} aria-labelledby={`g-${g.id}`} className="mt-10">
            <h2 id={`g-${g.id}`} className="text-22 font-semibold tracking-n030">
              {g.title}
            </h2>
            {REGISTRY.filter((e) => e.group === g.id).map((e) => (
              <EntryCard key={e.name} e={e} />
            ))}
          </section>
        ))}
      </main>
      <Toaster />
    </SkeletonTheme>
  );
}
