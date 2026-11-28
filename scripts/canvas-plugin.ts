/**
 * Design canvas dev server plugin (`apply: "serve"`: never part of a build).
 *
 * - Serves the SPA shell for /canvas* and for any page loaded with `?fixture=` (canvas frames),
 *   by rewriting them to "/" before the Worker sees them: those routes don't exist on the
 *   server (production 404s /canvas) and fixture frames must not depend on the local database.
 * - GET  /__canvas/tokens  the editable tokens parsed from src/client/styles/tokens.css
 * - POST /__canvas/tokens  validate a Tokens body and write it back to that file only
 *   (CANVAS_TOKENS_FILE overrides the path, for tests).
 */
import { readFileSync, writeFileSync } from "node:fs";
import type { IncomingMessage, ServerResponse } from "node:http";
import { resolve } from "node:path";

import type { Plugin } from "vite";

import { parseTokensCss, validateTokens, writeTokensCss } from "../src/client/canvas/tokens-model";

const MAX_BODY = 16 * 1024;

export const tokensFile = () => resolve(process.env.CANVAS_TOKENS_FILE ?? "src/client/styles/tokens.css");

function send(res: ServerResponse, status: number, body: unknown) {
  res.statusCode = status;
  res.setHeader("content-type", "application/json");
  res.setHeader("cache-control", "no-store");
  res.end(JSON.stringify(body));
}

function readBody(req: IncomingMessage): Promise<string> {
  return new Promise((ok, fail) => {
    let size = 0;
    const chunks: Buffer[] = [];
    req.on("data", (c: Buffer) => {
      size += c.length;
      if (size > MAX_BODY) {
        fail(new Error("Body too large."));
        req.destroy();
      } else chunks.push(c);
    });
    req.on("end", () => ok(Buffer.concat(chunks).toString("utf8")));
    req.on("error", fail);
  });
}

/** Save handler, exported for tests: returns [status, body]. */
export function saveTokens(raw: string, file = tokensFile()): [number, unknown] {
  let json: unknown;
  try {
    json = JSON.parse(raw);
  } catch {
    return [422, { error: "Body must be JSON." }];
  }
  const v = validateTokens(json, { forSave: true });
  if (!v.ok) return [422, { error: v.error }];
  const css = readFileSync(file, "utf8");
  const next = writeTokensCss(css, v.value);
  if (next !== css) writeFileSync(file, next);
  return [200, { tokens: parseTokensCss(next) }];
}

export function canvasPlugin(): Plugin {
  return {
    name: "stxcks-design-canvas",
    apply: "serve",
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const url = new URL(req.url ?? "/", "http://localhost");
        if (url.pathname === "/__canvas/tokens") {
          // Same-origin only: a page on another site must not be able to rewrite the file.
          const origin = req.headers.origin;
          if (origin && new URL(origin).host !== req.headers.host) return send(res, 403, { error: "Cross-origin request." });
          try {
            if (req.method === "GET") return send(res, 200, { tokens: parseTokensCss(readFileSync(tokensFile(), "utf8")) });
            if (req.method === "POST") {
              if (!String(req.headers["content-type"]).startsWith("application/json")) return send(res, 415, { error: "Send application/json." });
              readBody(req)
                .then((raw) => send(res, ...saveTokens(raw)))
                .catch((err: Error) => send(res, 500, { error: err.message }));
              return;
            }
            return send(res, 405, { error: "GET or POST." });
          } catch (err) {
            return send(res, 500, { error: (err as Error).message });
          }
        }
        // Fixture frames preload /api/img/:id heroes (main.tsx) for articles that aren't in the
        // local database: answer with a flat placeholder instead of a 404.
        if (url.pathname.startsWith("/api/img/") && String(req.headers.referer).includes("fixture=")) {
          res.setHeader("content-type", "image/svg+xml");
          res.setHeader("cache-control", "no-store");
          return res.end("<svg xmlns='http://www.w3.org/2000/svg' width='600' height='400'><rect width='600' height='400' fill='gray'/></svg>");
        }
        const html = req.method === "GET" && String(req.headers.accept).includes("text/html");
        if (html && (url.pathname === "/canvas" || url.pathname.startsWith("/canvas/") || url.searchParams.has("fixture"))) {
          req.url = "/";
          (req as IncomingMessage & { originalUrl?: string }).originalUrl = "/";
        }
        next();
      });
    },
  };
}
