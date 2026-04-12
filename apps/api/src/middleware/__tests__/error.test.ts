import { describe, it, expect } from "bun:test";
import { Hono } from "hono";
import { errorHandler } from "../error";

function createApp() {
  const app = new Hono();
  app.onError(errorHandler);
  return app;
}

describe("errorHandler", () => {
  it("passes through successful responses", async () => {
    const app = createApp();
    app.get("/ok", (c) => c.json({ status: "ok" }));

    const res = await app.request("/ok");
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.status).toBe("ok");
  });

  it("catches thrown errors and returns JSON with 500", async () => {
    const app = createApp();
    app.get("/fail", () => {
      throw new Error("Something broke");
    });

    const res = await app.request("/fail");
    expect(res.status).toBe(500);
    const body = await res.json();
    expect(body.error).toBe("Something broke");
  });

  it("includes the error message from async handlers", async () => {
    const app = createApp();
    app.get("/async-fail", async () => {
      throw new Error("Async failure");
    });

    const res = await app.request("/async-fail");
    expect(res.status).toBe(500);
    const body = await res.json();
    expect(body.error).toBe("Async failure");
  });
});
