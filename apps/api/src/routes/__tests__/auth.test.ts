import { describe, it, expect, beforeAll, mock, beforeEach } from "bun:test";
import { Hono } from "hono";

const mockQuery = mock(() => Promise.resolve([]));
const mockExecute = mock(() => Promise.resolve());

mock.module("../../integrations/database", () => ({
  query: mockQuery,
  execute: mockExecute,
}));

const mockSendVerification = mock(() => Promise.resolve());
const mockSendMagicLink = mock(() => Promise.resolve());

mock.module("../../integrations/auth", () => ({
  sendVerificationEmail: mockSendVerification,
  sendMagicLink: mockSendMagicLink,
  generateCode: mock(() => "123456"),
}));

let app: Hono;

beforeAll(async () => {
  const { default: authRoutes } = await import("../auth");
  app = new Hono();
  app.route("/api/auth", authRoutes);
});

beforeEach(() => {
  mockQuery.mockReset();
  mockExecute.mockReset();
  mockSendVerification.mockReset();
  mockSendMagicLink.mockReset();

  // Default: no results
  mockQuery.mockImplementation(() => Promise.resolve([]));
  mockExecute.mockImplementation(() => Promise.resolve());
});

describe("POST /api/auth/send-code", () => {
  it("sends a verification code for a valid email", async () => {
    const res = await app.request("/api/auth/send-code", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: "test@example.com" }),
    });

    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.message).toContain("sent");
    expect(mockExecute).toHaveBeenCalled();
    expect(mockSendVerification).toHaveBeenCalledWith(
      "test@example.com",
      "123456"
    );
  });

  it("returns 400 when email is missing", async () => {
    const res = await app.request("/api/auth/send-code", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({}),
    });

    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.error).toContain("Email");
  });
});

describe("POST /api/auth/verify-code", () => {
  it("returns a session token for a valid code", async () => {
    // First call: verify code (returns match)
    // Second call: get user id
    // Third call: auth middleware (if applicable)
    let callCount = 0;
    mockQuery.mockImplementation(() => {
      callCount++;
      if (callCount === 1) return Promise.resolve([{ email: "test@example.com" }]);
      if (callCount === 2) return Promise.resolve([{ id: "user-1" }]);
      return Promise.resolve([]);
    });

    const res = await app.request("/api/auth/verify-code", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: "test@example.com", code: "123456" }),
    });

    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.token).toBeDefined();
    expect(typeof body.token).toBe("string");
  });

  it("returns 401 for an invalid code", async () => {
    mockQuery.mockImplementation(() => Promise.resolve([]));

    const res = await app.request("/api/auth/verify-code", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: "test@example.com", code: "000000" }),
    });

    expect(res.status).toBe(401);
    const body = await res.json();
    expect(body.error).toContain("Invalid");
  });

  it("returns 400 when email or code is missing", async () => {
    const res = await app.request("/api/auth/verify-code", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: "test@example.com" }),
    });

    expect(res.status).toBe(400);
  });
});

describe("POST /api/auth/send-magic-link", () => {
  it("sends a magic link for a valid email", async () => {
    const res = await app.request("/api/auth/send-magic-link", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: "test@example.com" }),
    });

    expect(res.status).toBe(200);
    expect(mockSendMagicLink).toHaveBeenCalled();
    expect(mockExecute).toHaveBeenCalled();
  });

  it("returns 400 when email is missing", async () => {
    const res = await app.request("/api/auth/send-magic-link", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({}),
    });

    expect(res.status).toBe(400);
  });
});

describe("POST /api/auth/verify-magic-link", () => {
  it("returns a session token for a valid magic link", async () => {
    let callCount = 0;
    mockQuery.mockImplementation(() => {
      callCount++;
      if (callCount === 1) return Promise.resolve([{ email: "test@example.com" }]);
      if (callCount === 2) return Promise.resolve([{ id: "user-1" }]);
      return Promise.resolve([]);
    });

    const res = await app.request("/api/auth/verify-magic-link", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token: "magic-token-123" }),
    });

    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.token).toBeDefined();
  });

  it("returns 401 for an invalid magic link token", async () => {
    mockQuery.mockImplementation(() => Promise.resolve([]));

    const res = await app.request("/api/auth/verify-magic-link", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token: "invalid-token" }),
    });

    expect(res.status).toBe(401);
  });
});

describe("GET /api/auth/me", () => {
  it("returns 401 without auth header", async () => {
    const res = await app.request("/api/auth/me");
    expect(res.status).toBe(401);
  });

  it("returns user data with valid auth", async () => {
    let callCount = 0;
    mockQuery.mockImplementation(() => {
      callCount++;
      // First call: auth middleware session lookup
      if (callCount === 1)
        return Promise.resolve([
          { user_id: "user-1", expires_at: "2099-01-01" },
        ]);
      // Second call: user lookup
      if (callCount === 2)
        return Promise.resolve([
          {
            id: "user-1",
            email: "test@example.com",
            name: "Test User",
            created_at: "2024-01-01",
          },
        ]);
      return Promise.resolve([]);
    });

    const res = await app.request("/api/auth/me", {
      headers: { Authorization: "Bearer valid-token" },
    });

    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.user.email).toBe("test@example.com");
    expect(body.user.id).toBe("user-1");
  });
});
