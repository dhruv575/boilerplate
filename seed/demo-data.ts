/**
 * Small, deterministic demo data: 7 fictional writers, ~22 long-form posts (seed/demo-posts.ts:
 * one draft and one scheduled among them), likes, comments and follows. Used by
 * `bun run seed:demo` (and `bun run setup`), the tests, and the remote demo load.
 * Timestamps are relative to `now` so Home always has fresh content.
 *
 * Demo login: demo@example.com / starter-demo
 */
import { readingMinutes } from "../src/shared/markdown";
import { DEMO_AUTHORS, DEMO_POSTS } from "./demo-posts";

export const DEMO_EMAIL = "demo@example.com";
export const DEMO_PASSWORD = "starter-demo";
export const DEMO_PASSWORD_HASH =
  "4fcb67fc33b635b29b5ad253819dda27:8d525f964acc62dcc22dea2426f78aff99fd86a96a7f503a10a8fa64568caee544b10ce09b2073660a96e0f92d1e06360a401b867d578d2c90e5d383b759f313";

const HOUR = 3_600_000;
const DAY = 24 * HOUR;

const COMMENTS = [
  "This is the clearest explanation of this I have read. Saving it.",
  "I tried this last weekend and it worked exactly as you said.",
  "Lovely piece. The second section especially.",
  "I disagree a little with the ending, but I liked how you got there.",
  "Thank you for writing this down. Sending it to my sister.",
  "The list in the middle is going on my fridge.",
  "More of this, please.",
  "Funny, I had almost the same experience last year.",
  "Small thing: the link near the end seems to point somewhere else. Great post otherwise.",
  "I read this twice. It holds up the second time.",
];

/** Deterministic pseudo-random numbers (mulberry32), so the demo is the same every load. */
function rng(seed: number) {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function buildDemo(now = Date.now()) {
  const rand = rng(42);
  const users = DEMO_AUTHORS.map((a, i) => ({
    id: a.id,
    name: a.name,
    handle: a.handle,
    bio: a.bio,
    email: a.id === "u_demo" ? DEMO_EMAIL : `${a.handle}@example.com`,
    createdAt: new Date(now - (90 + i * 7) * DAY).toISOString(),
  }));
  const byHandle = new Map(users.map((u) => [u.handle, u.id]));
  // Ids follow publish order (oldest first), so newer posts have higher ids, like real use.
  const ordered = [...DEMO_POSTS].sort((a, b) => b.daysAgo - a.daysAgo);
  const posts = ordered.map((p, i) => {
    const status = p.status ?? "published";
    const at = now - p.daysAgo * DAY;
    return {
      id: i + 1,
      user_id: byHandle.get(p.author)!,
      title: p.title,
      subtitle: p.subtitle,
      body: p.body.trim(),
      status,
      published_at: status === "draft" ? null : at,
      reading_minutes: readingMinutes(p.body),
      created_at: Math.min(at, now) - 2 * HOUR,
      updated_at: Math.min(at, now),
    };
  });
  const published = posts.filter((p) => p.status === "published");
  const likes: { user_id: string; post_id: number; created_at: number }[] = [];
  const comments: { post_id: number; user_id: string; body: string; created_at: number }[] = [];
  for (const p of published) {
    for (const u of users) {
      if (u.id === p.user_id) continue;
      if (rand() < 0.45) likes.push({ user_id: u.id, post_id: p.id, created_at: p.published_at! + Math.floor(rand() * 20 + 1) * HOUR });
    }
    const n = Math.floor(rand() * 3);
    for (let k = 0; k < n; k++) {
      const u = users[1 + Math.floor(rand() * (users.length - 1))]!;
      if (u.id === p.user_id) continue;
      comments.push({ post_id: p.id, user_id: u.id, body: COMMENTS[Math.floor(rand() * COMMENTS.length)]!, created_at: p.published_at! + (k + 1) * 3 * HOUR });
    }
  }
  const writers = users.slice(1);
  const follows = [
    ...["u_maya", "u_theo", "u_jonah"].map((followee_id) => ({ follower_id: "u_demo", followee_id })),
    ...writers.flatMap((u, i) => [
      { follower_id: u.id, followee_id: writers[(i + 1) % writers.length]!.id },
      { follower_id: u.id, followee_id: writers[(i + 3) % writers.length]!.id },
    ]),
    { follower_id: "u_maya", followee_id: "u_demo" },
  ];
  return { users, posts, likes, comments, follows };
}

const q = (v: unknown) => (v == null ? "NULL" : typeof v === "number" ? String(v) : `'${String(v).replace(/'/g, "''")}'`);

/** SQL statements that wipe app data and insert the demo set (post bodies keep their newlines). */
export function demoStatements(now = Date.now()): string[] {
  const d = buildDemo(now);
  const ids = d.users.map((u) => q(u.id)).join(",");
  const out = [
    "DELETE FROM comment;",
    "DELETE FROM post_like;",
    "DELETE FROM follow;",
    "DELETE FROM post;",
    `DELETE FROM session WHERE userId IN (${ids});`,
    `DELETE FROM account WHERE userId IN (${ids});`,
    `DELETE FROM "user" WHERE id IN (${ids});`,
    "DELETE FROM sqlite_sequence WHERE name IN ('post', 'comment');",
  ];
  for (const u of d.users) {
    out.push(
      `INSERT INTO "user" (id, name, email, emailVerified, handle, bio, createdAt, updatedAt) VALUES (${[u.id, u.name, u.email, 1, u.handle, u.bio, u.createdAt, u.createdAt].map(q).join(", ")});`,
    );
  }
  out.push(
    `INSERT INTO account (id, accountId, providerId, userId, password, createdAt, updatedAt) VALUES ('acct_demo', 'u_demo', 'credential', 'u_demo', ${q(DEMO_PASSWORD_HASH)}, ${q(d.users[0]!.createdAt)}, ${q(d.users[0]!.createdAt)});`,
  );
  for (const p of d.posts) {
    out.push(
      `INSERT INTO post (id, user_id, title, subtitle, body, status, published_at, reading_minutes, created_at, updated_at) VALUES (${[
        p.id,
        p.user_id,
        p.title,
        p.subtitle,
        p.body,
        p.status,
        p.published_at,
        p.reading_minutes,
        p.created_at,
        p.updated_at,
      ]
        .map(q)
        .join(", ")});`,
    );
  }
  for (const l of d.likes) out.push(`INSERT INTO post_like (user_id, post_id, created_at) VALUES (${[l.user_id, l.post_id, l.created_at].map(q).join(", ")});`);
  for (const c of d.comments)
    out.push(`INSERT INTO comment (post_id, user_id, body, created_at) VALUES (${[c.post_id, c.user_id, c.body, c.created_at].map(q).join(", ")});`);
  for (const f of d.follows)
    out.push(`INSERT OR IGNORE INTO follow (follower_id, followee_id, created_at) VALUES (${[f.follower_id, f.followee_id, now].map(q).join(", ")});`);
  return out;
}

/** The same, as one SQL file (`wrangler d1 execute --file`). */
export const demoSql = (now = Date.now()) => demoStatements(now).join("\n");
