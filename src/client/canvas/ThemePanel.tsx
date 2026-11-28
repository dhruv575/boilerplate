/*
 * Docked theme panel (dev only): edit tokens live, preview presets, check contrast, and save
 * back to tokens.css. Every change is broadcast to all board frames (theme-state.ts).
 */
import { type CSSProperties, useState } from "react";

import { Button, cx } from "../ui/primitives";
import { PillTabs, Segmented } from "../ui/tabs";
import { TextInput } from "../ui/text-input";
import type { Scheme } from "./channel";
import { contrastChecks } from "./contrast";
import presets from "./presets.json";
import type { CanvasTheme } from "./theme-state";
import { COLOR_KEYS, COLOR_LABELS, type ColorKey, FONTS, type FontKey, googleFontUrl, type Tokens } from "./tokens-model";

export const PRESETS = presets as Record<string, { label: string; tokens: Tokens }>;
const HEX = /^#[0-9a-f]{6}$/i;

function ColorField({ k, value, onChange }: { k: ColorKey; value: string; onChange: (v: string) => void }) {
  // Local text so a half-typed hex doesn't fight the value; adopt outside changes (presets) during render.
  const [text, setText] = useState(value);
  const [seen, setSeen] = useState(value);
  if (value !== seen) {
    setSeen(value);
    setText(value);
  }
  const id = `color-${k}`;
  return (
    <div className="flex items-center gap-2" data-color={k}>
      <label htmlFor={id} className="w-24 shrink-0 text-13 text-muted-strong">
        {COLOR_LABELS[k]}
      </label>
      <span
        className="relative block size-8 shrink-0 overflow-hidden rounded-md border border-line-strong bg-(--swatch)"
        style={{ "--swatch": value } as CSSProperties}
      >
        {/* oxlint-disable-next-line stxcks/no-raw-controls -- native color picker (dev-only canvas); no UI SDK equivalent */}
        <input
          type="color"
          aria-label={`${COLOR_LABELS[k]} picker`}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className="absolute inset-0 size-full cursor-pointer opacity-0"
        />
      </span>
      <TextInput
        id={id}
        value={text}
        spellCheck={false}
        onChange={(e) => {
          const v = (e.target as HTMLInputElement).value.trim();
          setText(v);
          if (HEX.test(v)) onChange(v.toLowerCase());
        }}
      />
    </div>
  );
}

const nums = <T extends number>(xs: T[], fmt: (n: T) => string) => xs.map((n) => ({ value: String(n), label: fmt(n) }));

export function ThemePanel({ theme }: { theme: CanvasTheme }) {
  const [editing, setEditing] = useState<"light" | "dark">("light");
  const s = theme.state;
  if (!s)
    return (
      <aside aria-label="Theme" className="w-90 shrink-0 border-l border-line bg-bg p-5 text-14 text-muted">
        {theme.error ? String(theme.error) : "Loading tokens"}
      </aside>
    );
  const t = s.tokens;
  const checks = contrastChecks(t);
  const failing = checks.filter((c) => !c.pass);
  const preset = Object.entries(PRESETS).find(([, p]) => JSON.stringify(p.tokens) === JSON.stringify(t))?.[0] ?? null;
  const previewOnly = !!googleFontUrl(t.font);
  const setColor = (k: ColorKey, v: string) => theme.setTokens((x) => ({ ...x, [editing]: { ...x[editing], [k]: v } }));

  return (
    <aside aria-label="Theme" data-theme-panel className="flex w-90 shrink-0 flex-col overflow-y-auto border-l border-line bg-bg text-fg">
      <div className="grid gap-6 p-5">
        <section aria-labelledby="tp-presets" className="grid gap-2">
          <h2 id="tp-presets" className="text-15 font-semibold">
            Presets
          </h2>
          <div className="grid grid-cols-2 gap-2">
            {Object.entries(PRESETS).map(([id, p]) => (
              <Button
                key={id}
                size="sm"
                variant={preset === id ? "primary" : "secondary"}
                data-preset={id}
                onClick={() => theme.setTokens(() => structuredClone(p.tokens))}
              >
                {p.label}
              </Button>
            ))}
          </div>
        </section>

        <section aria-labelledby="tp-mode" className="grid gap-2">
          <h2 id="tp-mode" className="text-15 font-semibold">
            Mode
          </h2>
          <Segmented<Scheme>
            label="Color scheme"
            value={s.scheme}
            onChange={(v) => v && theme.set({ scheme: v })}
            options={[
              { value: "system", label: "System" },
              { value: "light", label: "Light" },
              { value: "dark", label: "Dark" },
            ]}
          />
        </section>

        <section aria-labelledby="tp-colors" className="grid gap-3">
          <div className="flex items-center justify-between gap-3">
            <h2 id="tp-colors" className="text-15 font-semibold">
              Colors
            </h2>
            <Segmented<"light" | "dark">
              label="Editing"
              className="w-40"
              value={editing}
              onChange={(v) => v && setEditing(v)}
              options={[
                { value: "light", label: "Light" },
                { value: "dark", label: "Dark" },
              ]}
            />
          </div>
          {COLOR_KEYS.map((k) => (
            <ColorField key={`${editing}-${k}`} k={k} value={t[editing][k]} onChange={(v) => setColor(k, v)} />
          ))}
        </section>

        <section aria-labelledby="tp-contrast" className="grid gap-1.5" data-contrast>
          <h2 id="tp-contrast" className="text-15 font-semibold">
            Contrast (AA 4.5:1)
          </h2>
          {failing.length === 0 ? (
            <p className="text-13 text-muted">All pairs pass in light and dark.</p>
          ) : (
            <ul className="grid gap-1">
              {failing.map((c) => (
                <li key={`${c.scheme}-${c.label}`} data-contrast-fail className="text-13 text-danger">
                  {c.label} ({c.scheme}): <span className="num">{c.ratio.toFixed(2)}</span>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section aria-labelledby="tp-type" className="grid gap-2">
          <h2 id="tp-type" className="text-15 font-semibold">
            Type
          </h2>
          <PillTabs<FontKey>
            label="Font family"
            className="flex-wrap"
            value={t.font}
            onChange={(v) => theme.setTokens((x) => ({ ...x, font: v }))}
            options={(Object.keys(FONTS) as FontKey[]).map((k) => ({ value: k, label: FONTS[k].label }))}
          />
          {previewOnly && <p className="text-12_5 text-muted">Google font: preview only. Add its stylesheet to index.html before saving it.</p>}
          <Segmented
            label="Type scale"
            value={String(t.typeScale)}
            onChange={(v) => v && theme.setTokens((x) => ({ ...x, typeScale: Number(v) }))}
            options={nums([0.9, 0.95, 1, 1.05, 1.1], (n) => `${Math.round(n * 100)}%`)}
          />
        </section>

        <section aria-labelledby="tp-shape" className="grid gap-2">
          <h2 id="tp-shape" className="text-15 font-semibold">
            Radius and density
          </h2>
          <Segmented
            label="Radius"
            value={String(t.radius)}
            onChange={(v) => v && theme.setTokens((x) => ({ ...x, radius: Number(v) }))}
            options={nums([0, 2, 4, 8, 12, 16], (n) => `${n}`)}
          />
          <Segmented
            label="Density"
            value={String(t.density)}
            onChange={(v) => v && theme.setTokens((x) => ({ ...x, density: Number(v) }))}
            options={[
              { value: "0.9", label: "Compact" },
              { value: "1", label: "Default" },
              { value: "1.1", label: "Comfy" },
            ]}
          />
        </section>
      </div>

      <div className="sticky bottom-0 mt-auto grid gap-2 border-t border-line bg-bg p-5">
        <div className="grid grid-cols-3 gap-2">
          <Button variant="primary" size="sm" disabled={previewOnly || !theme.dirty || theme.status.kind === "saving"} onClick={() => void theme.save()}>
            Save
          </Button>
          <Button size="sm" onClick={theme.reset}>
            Reset
          </Button>
          <Button size="sm" onClick={() => void theme.copyCss()}>
            Copy CSS
          </Button>
        </div>
        <p role="status" className={cx("min-h-5 text-12_5", theme.status.kind === "error" ? "text-danger" : "text-muted")}>
          {theme.status.text ?? (theme.dirty ? "Unsaved changes" : "Matches tokens.css")}
        </p>
      </div>
    </aside>
  );
}
