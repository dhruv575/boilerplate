import { Hono } from "hono";
import { query, execute } from "../integrations/database";
import { requireAuth } from "../middleware/auth";
import type { AppEnv } from "../types";

const db = new Hono<AppEnv>();

db.use("*", requireAuth);

db.post("/query", async (c) => {
  const body = await c.req.json<{ sql?: string; params?: unknown[] }>();

  if (!body.sql) {
    return c.json({ error: "SQL query is required" }, 400);
  }

  const results = await query(body.sql, body.params ?? []);
  return c.json({ results });
});

db.post("/execute", async (c) => {
  const body = await c.req.json<{ sql?: string; params?: unknown[] }>();

  if (!body.sql) {
    return c.json({ error: "SQL statement is required" }, 400);
  }

  await execute(body.sql, body.params ?? []);
  return c.json({ success: true });
});

export default db;
