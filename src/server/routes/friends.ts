import { Hono } from "hono";

import type { FriendPerson, FriendState, FriendsData } from "../../shared/types";
import { type AppEnv, HttpError, requireUser } from "../env";

/**
 * Friends: request -> accept, mutual (modeled on Cosign's connect flow).
 * One `friendship` row per unordered pair; decline, cancel and remove delete it.
 * Sending to someone who already asked you accepts both ways.
 */
export const friendRoutes = new Hono<AppEnv>();

/** Requests a reader may send per 24 hours (spam guard). */
export const FRIEND_REQUESTS_PER_DAY = 20;

const pair = (a: string, b: string) => (a < b ? [a, b] : [b, a]);

/** The viewer's friend ids as a subquery (two index seeks). Bind the viewer id as `?${n}`. */
export const FRIEND_IDS = (n = 1) =>
  `SELECT user_hi FROM friendship WHERE user_lo = ?${n} AND status = 'accepted'
   UNION ALL SELECT user_lo FROM friendship WHERE user_hi = ?${n} AND status = 'accepted'`;

export async function friendState(db: D1Database, viewer: string | undefined, other: string): Promise<FriendState> {
  if (!viewer) return "none";
  if (viewer === other) return "self";
  const [lo, hi] = pair(viewer, other);
  const row = await db
    .prepare(`SELECT status, requester FROM friendship WHERE user_lo = ? AND user_hi = ?`)
    .bind(lo, hi)
    .first<{ status: string; requester: string }>();
  if (!row) return "none";
  if (row.status === "accepted") return "friends";
  return row.requester === viewer ? "outgoing" : "incoming";
}

export async function friendCount(db: D1Database, userId: string) {
  const r = await db
    .prepare(
      `SELECT (SELECT count(*) FROM friendship WHERE user_lo = ?1 AND status = 'accepted')
            + (SELECT count(*) FROM friendship WHERE user_hi = ?1 AND status = 'accepted') AS n`,
    )
    .bind(userId)
    .first<{ n: number }>();
  return r?.n ?? 0;
}

async function target(db: D1Database, handle: string) {
  const u = await db.prepare(`SELECT id, name FROM "user" WHERE handle = ?`).bind(handle.toLowerCase()).first<{ id: string; name: string }>();
  if (!u) throw new HttpError(404, "Reader not found.");
  return u;
}

/** Send (or accept, when they already asked you). */
friendRoutes.post("/users/:handle/friend", async (c) => {
  const me = requireUser(c);
  const db = c.env.DB;
  const them = await target(db, c.req.param("handle"));
  if (them.id === me.id) throw new HttpError(422, "You can't add yourself.");
  const state = await friendState(db, me.id, them.id);
  const [lo, hi] = pair(me.id, them.id);
  const now = Date.now();
  if (state === "incoming") {
    await db.prepare(`UPDATE friendship SET status = 'accepted', accepted_at = ? WHERE user_lo = ? AND user_hi = ?`).bind(now, lo, hi).run();
    return c.json({ state: "friends" satisfies FriendState });
  }
  if (state !== "none") return c.json({ state });
  const recent = await db
    .prepare(`SELECT count(*) AS n FROM friendship WHERE requester = ? AND created_at >= ?`)
    .bind(me.id, now - 24 * 60 * 60 * 1000)
    .first<{ n: number }>();
  if ((recent?.n ?? 0) >= FRIEND_REQUESTS_PER_DAY) throw new HttpError(429, "That's a lot of requests today. Try again tomorrow.");
  await db
    .prepare(`INSERT OR IGNORE INTO friendship (user_lo, user_hi, requester, addressee, status, created_at) VALUES (?, ?, ?, ?, 'pending', ?)`)
    .bind(lo, hi, me.id, them.id, now)
    .run();
  return c.json({ state: "outgoing" satisfies FriendState });
});

friendRoutes.post("/users/:handle/friend/accept", async (c) => {
  const me = requireUser(c);
  const them = await target(c.env.DB, c.req.param("handle"));
  const [lo, hi] = pair(me.id, them.id);
  const r = await c.env.DB.prepare(
    `UPDATE friendship SET status = 'accepted', accepted_at = ? WHERE user_lo = ? AND user_hi = ? AND addressee = ? AND status = 'pending'`,
  )
    .bind(Date.now(), lo, hi, me.id)
    .run();
  if (!r.meta.changes) throw new HttpError(404, "No request to accept.");
  return c.json({ state: "friends" satisfies FriendState });
});

/** Cancel a sent request, decline a received one, or remove a friend. */
friendRoutes.delete("/users/:handle/friend", async (c) => {
  const me = requireUser(c);
  const them = await target(c.env.DB, c.req.param("handle"));
  const [lo, hi] = pair(me.id, them.id);
  await c.env.DB.prepare(`DELETE FROM friendship WHERE user_lo = ? AND user_hi = ?`).bind(lo, hi).run();
  return c.json({ state: "none" satisfies FriendState });
});

const PERSON = `u.name, u.handle, u.image`;

friendRoutes.get("/me/friends", async (c) => {
  const me = requireUser(c);
  const db = c.env.DB;
  const [incoming, outgoing, friends] = await Promise.all([
    db
      .prepare(
        `SELECT ${PERSON}, f.created_at AS at, f.seen_at IS NULL AS unseen FROM friendship f JOIN "user" u ON u.id = f.requester
         WHERE f.addressee = ? AND f.status = 'pending' ORDER BY f.created_at DESC LIMIT 100`,
      )
      .bind(me.id)
      .all<FriendPerson & { unseen: number }>(),
    db
      .prepare(
        `SELECT ${PERSON}, f.created_at AS at FROM friendship f JOIN "user" u ON u.id = f.addressee
         WHERE f.requester = ? AND f.status = 'pending' ORDER BY f.created_at DESC LIMIT 100`,
      )
      .bind(me.id)
      .all<FriendPerson>(),
    friendsOf(db, me.id),
  ]);
  const data: FriendsData = {
    incoming: incoming.results.map((p) => ({ ...p, unseen: !!p.unseen })),
    outgoing: outgoing.results,
    friends,
  };
  return c.json(data);
});

/** Opening the inbox clears the badge. */
friendRoutes.post("/me/friends/seen", async (c) => {
  const me = requireUser(c);
  await c.env.DB.prepare(`UPDATE friendship SET seen_at = ? WHERE addressee = ? AND status = 'pending' AND seen_at IS NULL`).bind(Date.now(), me.id).run();
  return c.json({ ok: true });
});

/** Tab badge: pending requests the reader hasn't seen yet (one index range). */
friendRoutes.get("/me/friends/badge", async (c) => {
  const me = c.get("user");
  if (!me) return c.json({ unseen: 0 });
  const r = await c.env.DB.prepare(`SELECT count(*) AS n FROM friendship WHERE addressee = ? AND status = 'pending' AND seen_at IS NULL`)
    .bind(me.id)
    .first<{ n: number }>();
  return c.json({ unseen: r?.n ?? 0 });
});

async function friendsOf(db: D1Database, userId: string): Promise<FriendPerson[]> {
  const { results } = await db
    .prepare(
      `SELECT ${PERSON}, f.accepted_at AS at FROM friendship f
       JOIN "user" u ON u.id = CASE WHEN f.user_lo = ?1 THEN f.user_hi ELSE f.user_lo END
       WHERE (f.user_lo = ?1 OR f.user_hi = ?1) AND f.status = 'accepted'
       ORDER BY u.name LIMIT 500`,
    )
    .bind(userId)
    .all<FriendPerson>();
  return results;
}

/** Public: a reader's friends (count is public too; see docs/ARCHITECTURE.md › Friends). */
friendRoutes.get("/users/:handle/friends", async (c) => {
  const u = await target(c.env.DB, c.req.param("handle"));
  return c.json({ name: u.name, friends: await friendsOf(c.env.DB, u.id) });
});
