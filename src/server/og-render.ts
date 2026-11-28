/*
 * satori (layout -> SVG) + resvg (SVG -> PNG), both as precompiled wasm modules: Workers
 * can't compile wasm from bytes at runtime. Imported lazily by the /og route only, so the
 * cost is paid on a card miss, never on page requests.
 */
import "./og-shim";
import { initWasm, Resvg } from "@resvg/resvg-wasm";
import resvgWasm from "@resvg/resvg-wasm/index_bg.wasm?module";
import satori, { init as initSatori } from "satori/wasm";
import initYoga from "yoga-wasm-web";
import yogaWasm from "yoga-wasm-web/dist/yoga.wasm?module";

import { type El, H, W } from "./og-cards";

let ready: Promise<void> | null = null;
// initWasm throws if a previous module instance (e.g. after a dev HMR reload) already ran it.
const once = (p: Promise<unknown>) => p.catch((e: Error) => (/already initialized/i.test(e.message) ? undefined : Promise.reject(e)));
/**
 * Workers hand us precompiled WebAssembly.Module objects. Under Bun (tests, scripts) the
 * same `?module` import is a file path, which may be compiled at runtime there.
 */
async function wasm(m: unknown): Promise<WebAssembly.Module> {
  if (m instanceof WebAssembly.Module) return m;
  const path = String(m).replace(/\?module$/, "");
  // Absolute file path (C:\x or /x) -> file:// URL; already-a-URL stays as is.
  const isDrive = /^[a-z]:[\\/]/i.test(path);
  const url = /^[a-z]+:/i.test(path) && !isDrive ? path : `file:///${path.replace(/\\/g, "/").replace(/^\/+/, "")}`;
  // Not reachable in Workers (runtime compilation is disallowed there); typed loosely for that reason.
  const compile = (WebAssembly as unknown as { compile: (b: ArrayBuffer) => Promise<WebAssembly.Module> }).compile;
  return compile(await (await fetch(url)).arrayBuffer());
}
async function start() {
  const [yogaMod, resvgMod] = await Promise.all([wasm(yogaWasm), wasm(resvgWasm)]);
  await Promise.all([initYoga(yogaMod).then((yoga) => initSatori(yoga)), once(initWasm(resvgMod))]);
}
const boot = () => {
  ready ??= start().catch((e) => {
    ready = null; // allow a retry on the next request
    throw e;
  });
  return ready;
};

export async function renderPng(el: El, fonts: { regular: ArrayBuffer; semibold: ArrayBuffer }): Promise<Uint8Array> {
  await boot();
  const svg = await satori(el as unknown as Parameters<typeof satori>[0], {
    width: W,
    height: H,
    fonts: [
      { name: "Geist", data: fonts.regular, weight: 400, style: "normal" },
      { name: "Geist", data: fonts.semibold, weight: 600, style: "normal" },
    ],
  });
  return new Resvg(svg, { fitTo: { mode: "width", value: W } }).render().asPng();
}
