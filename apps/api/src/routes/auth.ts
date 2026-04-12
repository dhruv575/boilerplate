import { Hono } from "hono";
import { query, execute } from "../integrations/database";
import {
  sendVerificationEmail,
  sendMagicLink,
  generateCode,
} from "../integrations/auth";
import { requireAuth } from "../middleware/auth";
import { rateLimit } from "../middleware/rateLimit";
import type { AppEnv } from "../types";

// 5 requests per 15 minutes for email-sending endpoints
const authRateLimit = rateLimit(5, 15 * 60 * 1000);
// 10 attempts per 15 minutes for code verification
const verifyRateLimit = rateLimit(10, 15 * 60 * 1000);

type User = {
  id: string;
  email: string;
  name: string;
  created_at: string;
};

const auth = new Hono<AppEnv>();

auth.post("/send-code", authRateLimit, async (c) => {
  const body = await c.req.json<{ email?: string }>();

  if (!body.email) {
    return c.json({ error: "Email is required" }, 400);
  }

  const code = generateCode();
  const expiresAt = new Date(Date.now() + 10 * 60 * 1000).toISOString();

  await execute(
    "INSERT INTO verification_codes (email, code, expires_at) VALUES (?, ?, ?)",
    [body.email, code, expiresAt]
  );

  await sendVerificationEmail(body.email, code);

  return c.json({ message: "Verification code sent" });
});

auth.post("/verify-code", verifyRateLimit, async (c) => {
  const body = await c.req.json<{ email?: string; code?: string }>();

  if (!body.email || !body.code) {
    return c.json({ error: "Email and code are required" }, 400);
  }

  const rows = await query<{ email: string }>(
    "SELECT email FROM verification_codes WHERE email = ? AND code = ? AND expires_at > datetime('now')",
    [body.email, body.code]
  );

  if (rows.length === 0) {
    return c.json({ error: "Invalid or expired code" }, 401);
  }

  // Create or get user
  await execute(
    "INSERT OR IGNORE INTO users (email) VALUES (?)",
    [body.email]
  );

  const users = await query<{ id: string }>(
    "SELECT id FROM users WHERE email = ?",
    [body.email]
  );

  // Create session
  const token = crypto.randomUUID();
  const sessionExpiry = new Date(
    Date.now() + 30 * 24 * 60 * 60 * 1000
  ).toISOString();

  await execute(
    "INSERT INTO sessions (token, user_id, expires_at) VALUES (?, ?, ?)",
    [token, users[0].id, sessionExpiry]
  );

  // Clean up used code
  await execute(
    "DELETE FROM verification_codes WHERE email = ? AND code = ?",
    [body.email, body.code]
  );

  return c.json({ token });
});

auth.post("/send-magic-link", authRateLimit, async (c) => {
  const body = await c.req.json<{ email?: string }>();

  if (!body.email) {
    return c.json({ error: "Email is required" }, 400);
  }

  const token = crypto.randomUUID();
  const expiresAt = new Date(Date.now() + 10 * 60 * 1000).toISOString();

  await execute(
    "INSERT INTO magic_links (token, email, expires_at) VALUES (?, ?, ?)",
    [token, body.email, expiresAt]
  );

  const baseUrl = process.env.APP_URL || "http://localhost:3000";
  const url = `${baseUrl}/auth/verify?token=${token}`;
  await sendMagicLink(body.email, url);

  return c.json({ message: "Magic link sent" });
});

auth.post("/verify-magic-link", verifyRateLimit, async (c) => {
  const body = await c.req.json<{ token?: string }>();

  if (!body.token) {
    return c.json({ error: "Token is required" }, 400);
  }

  const rows = await query<{ email: string }>(
    "SELECT email FROM magic_links WHERE token = ? AND expires_at > datetime('now')",
    [body.token]
  );

  if (rows.length === 0) {
    return c.json({ error: "Invalid or expired link" }, 401);
  }

  const email = rows[0].email;

  // Create or get user
  await execute("INSERT OR IGNORE INTO users (email) VALUES (?)", [email]);

  const users = await query<{ id: string }>(
    "SELECT id FROM users WHERE email = ?",
    [email]
  );

  // Create session
  const sessionToken = crypto.randomUUID();
  const sessionExpiry = new Date(
    Date.now() + 30 * 24 * 60 * 60 * 1000
  ).toISOString();

  await execute(
    "INSERT INTO sessions (token, user_id, expires_at) VALUES (?, ?, ?)",
    [sessionToken, users[0].id, sessionExpiry]
  );

  // Clean up used magic link
  await execute("DELETE FROM magic_links WHERE token = ?", [body.token]);

  return c.json({ token: sessionToken });
});

auth.get("/me", requireAuth, async (c) => {
  const userId = c.get("userId");

  const users = await query<User>(
    "SELECT id, email, name, created_at FROM users WHERE id = ?",
    [userId]
  );

  if (users.length === 0) {
    return c.json({ error: "User not found" }, 404);
  }

  return c.json({ user: users[0] });
});

export default auth;
