import { Hono } from "hono";
import { cors } from "hono/cors";
import { validateEnv } from "./env";
import { errorHandler } from "./middleware/error";
import { logger } from "./middleware/logger";
import { registerRoutes } from "./routes";

validateEnv();

const app = new Hono();

app.use("*", logger);
app.use(
  "*",
  cors({
    origin: process.env.CORS_ORIGIN || "*",
  })
);

app.get("/api/health", (c) => {
  return c.json({ status: "ok" });
});

registerRoutes(app);

app.onError(errorHandler);

const port = parseInt(process.env.PORT || "3001");

console.log(`\n✓ API running on http://localhost:${port}\n`);

export default {
  port,
  fetch: app.fetch,
};
