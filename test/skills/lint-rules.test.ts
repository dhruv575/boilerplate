/**
 * Unit tests for lint/stxcks-plugin: one valid and one invalid case (at least) per rule,
 * run through oxlint's RuleTester on bun test.
 */
import { afterAll, describe, expect, it } from "bun:test";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";

import { rules } from "../../lint/stxcks-plugin/index.js";

// oxlint's RuleTester needs Node 22+ (raw transfer), so cases run through the real CLI instead:
// every case is written to its own fixture file, one oxlint run lints them all, and each test
// asserts the rule fired (invalid) or stayed quiet (valid) on its file.
const PAGE = "src/client/pages/Page.tsx";
const UI = "src/client/ui/thing.tsx";
const SERVER = "src/server/routes/thing.ts";

type Case = string | { code: string; filename?: string };
const at = (filename: string, ...codes: string[]) => codes.map((code) => ({ code, filename }));
const root = mkdtempSync(join(tmpdir(), "stxcks-lint-"));
const plan: { rule: string; kind: "valid" | "invalid"; file: string; code: string }[] = [];
function run(name: keyof typeof rules, valid: Case[], invalid: Case[]) {
  const add = (kind: "valid" | "invalid", c: Case, i: number) => {
    const { code, filename = PAGE } = typeof c === "string" ? { code: c } : c;
    const file = join(name, `${kind}-${i}`, filename).replaceAll("\\", "/");
    mkdirSync(join(root, dirname(file)), { recursive: true });
    writeFileSync(join(root, file), code);
    plan.push({ rule: name, kind, file, code });
  };
  valid.forEach((c, i) => add("valid", c, i));
  invalid.forEach((c, i) => add("invalid", c, i));
}
afterAll(() => rmSync(root, { recursive: true, force: true }));

// ui
run(
  "no-raw-controls",
  [
    ...at(UI, "const B = () => <button type='button' className='x' />;"),
    "const L = () => <button type='button' className={buttonClass('primary', 'md')} />;",
    "const primary = buttonClass('primary', 'hero'); const L = () => <button type='button' className={primary} />;",
    "const F = () => <input type='file' hidden />;",
  ],
  ["const B = () => <button type='button'>Go</button>;", "const I = () => <input />;", "const T = () => <textarea />;", "const S = () => <select />;"],
);
run(
  "icon-button-label",
  ["const B = () => <Button aria-label='Share'><Icon name='share' /></Button>;", "const B = () => <Button><Icon name='plus' /> Add</Button>;"],
  ["const B = () => <Button><Icon name='share' /></Button>;"],
);
run(
  "no-dot-separator",
  ["const s = 'Publication | Nov 27';", "const C = () => <span>a <Sep /> b</span>;"],
  ["const s = 'Publication · Nov 27';", "const C = () => <span>a • b</span>;", "const s = `x · ${1}`;"],
);
run("no-dashed-empty", ["const C = () => <div className='border border-line' />;"], ["const C = () => <div className='border border-dashed p-4' />;"]);
run(
  "sentence-case-labels",
  [
    "const C = () => <Button>Save for later</Button>;",
    "const C = () => <Button>Back to Discover</Button>;",
    "const C = () => <Button>Continue with GitHub</Button>;",
  ],
  ["const C = () => <Button>Save For Later</Button>;"],
);
run(
  "no-eyebrow",
  ["const C = () => <p className='text-13 text-muted' />;"],
  ["const C = () => <p className='text-xs uppercase' />;", "const C = () => <p className='tracking-widest' />;"],
);

// react-design
run("sdk-only-in-ui", [{ code: "import { Drawer } from '@ui-sdk/react/drawer';", filename: UI }], ["import { Drawer } from '@ui-sdk/react/drawer';"]);
run(
  "no-index-key",
  ["const C = ({ xs }) => xs.map((x) => <li key={x.id} />);", "const C = ({ xs }) => xs.map((x, i) => <li key={x.id} data-i={i} />);"],
  ["const C = ({ xs }) => xs.map((x, i) => <li key={i} />);", "const C = ({ xs }) => xs.map((x, i) => <li key={`row-${i}`} />);"],
);
run(
  "lazy-at-module-scope",
  ["const Page = lazy(() => import('./Page'));"],
  ["function Host() { const Page = lazy(() => import('./Page')); return <Page />; }"],
);
run(
  "no-numeric-and",
  ["const C = ({ count }) => <p>{count > 0 && <b />}</p>;", "const C = ({ open }) => <p>{open && <b />}</p>;"],
  ["const C = ({ count }) => <p>{count && <b />}</p>;", "const C = ({ xs }) => <p>{xs.length && <b />}</p>;"],
);
run(
  "specific-imports",
  ["import { Rating } from '@ui-sdk/react/rating';", { code: "import { animate } from 'motion';", filename: "src/client/ui/motion.tsx" }],
  ["import { Rating } from '@ui-sdk/react';", "import { animate } from 'motion';"],
);
run(
  "no-hex-colors",
  ["const c = 'text-muted';", { code: "const P = ['#fff', '#000'];", filename: "src/client/ui/Cover.tsx" }],
  ["const c = '#ff0000';", "const s = 'rgb(0 0 0)';"],
);
run(
  "no-decorative-effects",
  ["const C = () => <div className='shadow-dialog' />;"],
  ["const C = () => <div className='shadow-lg' />;", "const C = () => <div className='bg-linear-to-r' />;"],
);
run(
  "motion-rules",
  ["const C = () => <div className='transition-transform duration-200 ease-out' />;"],
  ["const C = () => <div className='transition-all' />;", "const C = () => <div className='duration-500' />;", "const C = () => <div className='ease-in' />;"],
);
run(
  "no-effect-fetch",
  [
    "function C() { const { data } = useQuery('/x'); return null; }",
    "function C() { const go = () => api('/x', { method: 'POST' }); return <Button onClick={go} />; }",
  ],
  [
    "function C() { useEffect(() => { fetch('/api/x'); }, []); return null; }",
    "function C() { useEffect(() => { void api('/x').then(setX); }, []); return null; }",
  ],
);
run("no-document-title", [{ code: "document.title = 'x';", filename: "src/client/components/Seo.tsx" }], ["document.title = 'x';"]);

// web-responsiveness
run(
  "no-visible-success-toast",
  ["notify(\"Couldn't save your rating\", 'Your change was undone.');", "notify('Link copied');"],
  ["notify('Saved');", "notify('Rated 4 stars');", "notify('Publication added');", "toast('Signed in');"],
);
run(
  "img-reserve-size",
  [
    "const C = () => <img src='x' alt='' loading='lazy' width={40} height={40} />;",
    "const C = () => <img src='x' alt='' loading='lazy' className='absolute inset-0 h-full w-full' />;",
  ],
  ["const C = () => <img src='x' alt='' />;", "const C = () => <img src='x' alt='' width={4} height={4} />;"],
);
run(
  "prefetch-links",
  ["const C = () => <Link to='/account'>A</Link>;"],
  ["const C = ({ id }) => <Link to={`/a/${id}`}>A</Link>;", "const C = () => <Link to='/p/x'>P</Link>;"],
);
run(
  "no-onclick-navigate",
  ["const C = () => <Button onClick={() => save()}>S</Button>;"],
  ["const C = () => <Button onClick={() => navigate('/x')}>Go</Button>;"],
);
run(
  "no-hand-rolled-loading",
  [
    { code: "import { Skeleton } from 'skullet';", filename: "src/client/ui/skeleton.tsx" },
    "const C = () => <MeasuredSkeleton label='Loading article'><A /></MeasuredSkeleton>;",
  ],
  ["const C = () => <div className='h-4 animate-pulse bg-surface' />;", "const C = () => <p>Loading…</p>;", "import { Skeleton } from 'skullet';"],
);

// mobile-web
run(
  "viewport-units",
  ["const C = () => <main className='min-h-svh' />;", { code: "const C = () => <div className='max-h-dvh pb-safe-12' />;", filename: UI }],
  [
    "const C = () => <main className='min-h-screen' />;",
    "const C = () => <main className='min-h-dvh' />;",
    "const C = () => <main className='pb-safe-12' />;",
    "const s = '100vh';",
  ],
);
run(
  "input-font-size",
  ["const C = () => <TextInput className='text-16 md:text-14' />;", "const C = () => <input type='search' className='text-14 max-md:text-16' />;"],
  ["const C = () => <TextInput className='text-14' />;", "const C = () => <textarea className='text-sm' />;"],
);
run(
  "tap-target-size",
  ["const C = () => <Button className='h-tap md:h-11' />;"],
  ["const C = () => <Button className='h-11' />;", "const C = () => <a className='max-md:size-11' />;"],
);
run("no-input-key", ["const C = () => <TextInput value={q} />;"], ["const C = ({ q }) => <TextInput key={q} value={q} />;"]);
run("no-deferred-focus", ["const f = () => input.focus();"], ["setTimeout(() => input.focus(), 300);", "window.setTimeout(() => el.current.focus(), 0);"]);
run("no-number-input", ["const C = () => <input type='text' inputMode='numeric' />;"], ["const C = () => <input type='number' />;"]);

// seo / security
run(
  "external-link-rel",
  ["const C = () => <a href='https://x.substack.com' target='_blank' rel='noopener noreferrer'>x</a>;"],
  ["const C = () => <a href='https://x' target='_blank'>x</a>;", "const C = () => <a href='https://x' target='_blank' rel='noreferrer'>x</a>;"],
);

// optimizing-queries / AGENTS
run(
  "no-select-star",
  [{ code: "db.prepare('SELECT id, name FROM publication WHERE id = ?');", filename: SERVER }],
  [
    { code: "db.prepare('SELECT * FROM publication WHERE id = ?');", filename: SERVER },
    { code: "db.prepare(`SELECT p.* FROM publication p WHERE p.slug = ?`);", filename: SERVER },
  ],
);
run(
  "no-sql-interpolation",
  [
    { code: "db.prepare(`${ARTICLE_SELECT} WHERE a.id = ?2`);", filename: SERVER },
    { code: "db.prepare(`SELECT id FROM t WHERE id IN (${ids.map(() => '?').join(',')})`);", filename: SERVER },
    { code: "db.prepare(`SELECT id FROM t WHERE a = ?${n}`);", filename: SERVER },
    { code: "db.prepare(`SELECT 1 FROM t WHERE x IN (${FRIEND_IDS(1)})`);", filename: SERVER },
  ],
  [
    { code: "db.prepare(`SELECT id FROM t WHERE name = '${name}'`);", filename: SERVER },
    { code: "db.prepare('SELECT id FROM t WHERE name = ' + name);", filename: SERVER },
  ],
);
run(
  "no-query-in-loop",
  [{ code: "async function f(db, ids) { await db.batch(ids.map((id) => db.prepare('DELETE FROM t WHERE id = ?').bind(id))); }", filename: SERVER }],
  [{ code: "async function f(db, ids) { for (const id of ids) await db.prepare('SELECT 1 FROM t WHERE id = ?').bind(id).first(); }", filename: SERVER }],
);
run(
  "no-unbounded-count",
  [{ code: "db.prepare('SELECT count(*) AS n FROM rating WHERE user_id = ?');", filename: SERVER }],
  [{ code: "db.prepare('SELECT count(*) AS n FROM article');", filename: SERVER }],
);
run(
  "no-offset-pagination",
  [{ code: "db.prepare('SELECT id FROM article WHERE (published_at, id) < (?, ?) ORDER BY published_at DESC LIMIT 20');", filename: SERVER }],
  [{ code: "db.prepare('SELECT id FROM article ORDER BY id LIMIT ? OFFSET ?');", filename: SERVER }],
);
run(
  "d1-via-helpers",
  [
    { code: "articles(db, uid, 'ORDER BY a.published_at DESC LIMIT 8');", filename: SERVER },
    { code: "db.prepare(`${ARTICLE_SELECT} ${tail}`);", filename: "src/server/db.ts" },
  ],
  [
    { code: "db.prepare(`${ARTICLE_SELECT} LIMIT 5`);", filename: SERVER },
    { code: "env.DB.exec('DELETE FROM t');", filename: SERVER },
  ],
);
run("no-bun-in-src", [{ code: "const f = Bun.file('x');", filename: "scripts/x.ts" }], [{ code: "const f = Bun.file('x');", filename: SERVER }]);

const config = {
  jsPlugins: [resolve("lint/stxcks-plugin/index.js").replaceAll("\\", "/")],
  categories: { correctness: "off" },
  rules: Object.fromEntries(Object.keys(rules).map((r) => [`stxcks/${r}`, "error"])),
};
writeFileSync(join(root, ".oxlintrc.json"), JSON.stringify(config));
const bin = resolve("node_modules/.bin", process.platform === "win32" ? "oxlint.exe" : "oxlint");
const proc = Bun.spawnSync([bin, "-f", "json", "."], { cwd: root });
const report = JSON.parse(proc.stdout.toString()) as { diagnostics: { code: string; filename: string; message: string }[] };
const hits = new Map<string, string[]>();
for (const d of report.diagnostics) {
  const m = d.code.match(/^stxcks\((.+)\)$/);
  if (!m) continue;
  const key = `${d.filename.replaceAll("\\", "/")}#${m[1]}`;
  hits.set(key, [...(hits.get(key) ?? []), d.message]);
}

describe("stxcks lint rules", () => {
  it("covers every rule with valid and invalid cases", () => {
    for (const r of Object.keys(rules)) {
      expect(
        plan.some((p) => p.rule === r && p.kind === "valid"),
        `${r} valid`,
      ).toBe(true);
      expect(
        plan.some((p) => p.rule === r && p.kind === "invalid"),
        `${r} invalid`,
      ).toBe(true);
    }
  });
  for (const p of plan) {
    it(`${p.rule} ${p.kind}: ${p.code.slice(0, 80)}`, () => {
      const got = hits.get(`${p.file}#${p.rule}`) ?? [];
      if (p.kind === "valid") expect(got).toEqual([]);
      else {
        expect(got.length).toBeGreaterThan(0);
        // Agent-friendly shape: what + why + "Fix:" + the skill rule reference.
        expect(got[0]).toMatch(
          /Fix: .+\((ui|react-design|web-responsiveness|mobile-web|seo|optimizing-queries|agents) [^)]+: (\.agents\/skills\/[a-z-]+\/SKILL\.md|AGENTS\.md)\)$/,
        );
      }
    });
  }
});
