/*
 * bun test harness: real D1 binding from Miniflare (wrangler getPlatformProxy), with
 * local persistence in a fresh temp dir per run, migrations applied once, and the Worker
 * called in-process: worker.fetch(request, env, ctx). Bun provides HTMLRewriter, Request,
 * crypto.subtle etc., so no test needs the workerd runtime.
 */
import { mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { getPlatformProxy } from "wrangler";

import worker from "../src/server/index";

/**
 * R2 stand-in (the only non-Miniflare binding). Miniflare's proxy can't stream an R2 object
 * body back into Bun (it hangs: its undici dispatcher path relies on Node internals Bun's
 * undici shim lacks), so BUCKET is an in-memory map with the exact surface the server uses:
 * put / get (body + httpMetadata) / head / delete. D1 is the real Miniflare binding.
 */
class MemoryBucket {
  #objects = new Map<string, { bytes: Uint8Array; httpMetadata?: { contentType?: string } }>();
  async put(key: string, value: ArrayBuffer | ArrayBufferView | string, opts?: { httpMetadata?: { contentType?: string } }) {
    const bytes =
      typeof value === "string"
        ? new TextEncoder().encode(value)
        : value instanceof ArrayBuffer
          ? new Uint8Array(value)
          : new Uint8Array(value.buffer, value.byteOffset, value.byteLength);
    this.#objects.set(key, { bytes: bytes.slice(), httpMetadata: opts?.httpMetadata });
    return { key, size: bytes.byteLength };
  }
  async head(key: string) {
    const o = this.#objects.get(key);
    return o ? { key, size: o.bytes.byteLength, httpMetadata: o.httpMetadata } : null;
  }
  async get(key: string) {
    const o = this.#objects.get(key);
    if (!o) return null;
    return {
      key,
      size: o.bytes.byteLength,
      httpMetadata: o.httpMetadata,
      get body() {
        return new Response(o.bytes as Uint8Array<ArrayBuffer>).body;
      },
      arrayBuffer: async () => o.bytes.slice().buffer,
    };
  }
  async delete(keys: string | string[]) {
    for (const k of Array.isArray(keys) ? keys : [keys]) this.#objects.delete(k);
  }
}

const dir = mkdtempSync(join(tmpdir(), "stxcks-test-"));
const proxy = await getPlatformProxy<Env>({ configPath: "wrangler.jsonc", persist: { path: dir } });

/** Static assets aren't built for unit tests: the HTML shell is a minimal stand-in. */
const SHELL = `<!doctype html><html><head><meta name="description" content="Rate and shelve the Substack articles you read." data-ssr><title data-ssr>Stxcks</title></head><body><div id="root"></div></body></html>`;

export const env = {
  ...proxy.env,
  BUCKET: new MemoryBucket(),
  // Files in public/ (e.g. OG fonts) are served as-is; everything else gets the shell.
  ASSETS: {
    fetch: async (req: Request) => {
      const path = new URL(req.url).pathname;
      const file = Bun.file(join("public", path));
      if (path !== "/" && (await file.exists())) return new Response(file);
      return new Response(SHELL, { headers: { "content-type": "text/html; charset=utf-8" } });
    },
  },
  // Like a fresh deploy: no auth secret or URL configured (both are derived at runtime).
  // The catalog self-seed is off; test/bootstrap.test.ts turns it on explicitly.
  AUTO_SEED: "0",
  GITHUB_CLIENT_ID: "",
  GITHUB_CLIENT_SECRET: "",
  DEV_MODE: "",
} as unknown as Env;

const ctx = { waitUntil() {}, passThroughOnException() {}, props: {} } as unknown as ExecutionContext;

/** Dispatch a request to the Worker exactly as Cloudflare would. */
export const dispatch = (req: Request) => worker.fetch(req as Parameters<typeof worker.fetch>[0], env, ctx) as Promise<Response>;

// Apply migrations (once per process; idempotent via a marker table check).
for (const file of readdirSync("migrations")
  .filter((f) => f.endsWith(".sql"))
  .sort()) {
  // Split on statement-ending semicolons, keeping CREATE TRIGGER ... BEGIN ... END; whole.
  const statements: string[] = [];
  let current: string[] = [];
  let inBlock = false;
  for (const line of readFileSync(join("migrations", file), "utf8").split("\n")) {
    const t = line.trim();
    if (!t || t.startsWith("--")) continue;
    current.push(line);
    if (/\bBEGIN$/i.test(t)) inBlock = true;
    if (inBlock ? /^END;$/i.test(t) : t.endsWith(";")) {
      statements.push(current.join("\n"));
      current = [];
      inBlock = false;
    }
  }
  await env.DB.batch(statements.map((s) => env.DB.prepare(s)));
}

// One Miniflare for the whole run (test files share the module); clean up at exit.
process.once("beforeExit", async () => {
  await proxy.dispose();
  rmSync(dir, { recursive: true, force: true });
});
