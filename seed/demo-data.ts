/**
 * Small, deterministic demo data: 8 fictional people, 40 posts, ratings with notes, follows
 * and a few collections. Used by `bun run seed:demo` (and `bun run setup`) and by the tests.
 * Timestamps are relative to `now` so "latest" and "trending" always have content.
 *
 * Demo login: demo@example.com / starter-demo
 */

export const DEMO_EMAIL = "demo@example.com";
export const DEMO_PASSWORD = "starter-demo";
export const DEMO_PASSWORD_HASH =
  "4fcb67fc33b635b29b5ad253819dda27:8d525f964acc62dcc22dea2426f78aff99fd86a96a7f503a10a8fa64568caee544b10ce09b2073660a96e0f92d1e06360a401b867d578d2c90e5d383b759f313";

/** [id, name, handle, bio] — u_demo first. */
const PEOPLE = [
  ["u_demo", "Demo User", "demo", "Trying things out. Everything here is sample data."],
  ["u_maya", "Maya Okafor", "maya", "Walks, maps and the long way round."],
  ["u_ben", "Ben Haddad", "ben", "Money, plumbing and spreadsheets."],
  ["u_ines", "Ines Albright", "ines", "Books, taste and late nights."],
  ["u_tomas", "Tomás Reyes", "tomas", "Cities, buildings and the people in them."],
  ["u_ada", "Ada Kim", "ada", "What the new papers actually say."],
  ["u_hana", "Hana Mori", "hana", "Cooking without hurry."],
  ["u_sam", "Sam Whitfield", "sam", null],
] as const;

/** Five posts per person (demo first): [title, body]. */
const POSTS: [string, string][] = [
  ["My first post", "Hello! This is a sample post so the demo account has something to show. Edit it, delete it, or write your own from the New button."],
  ["A small list of good tools", "A pencil that doesn't smudge, a notebook that lies flat, and a kitchen timer. Most good tools are boring on purpose."],
  ["What I learned building a bookshelf", "Measure twice, cut once, then measure again because the wall is not straight. Nothing in an old house is straight."],
  ["Weekend notes", "Long walk, short nap, one very good sandwich. Recommend all three."],
  ["Things I'd tell myself a year ago", "Start before you feel ready. Write things down. Most decisions are reversible; treat them that way."],

  [
    "The case for boring infrastructure",
    "The most important systems in your life were built to be ignored. Water mains, payment rails, the server your phone asked a question a few seconds ago.",
  ],
  [
    "What a map leaves out",
    "Every map is an argument. Here is the one my county has been making since 1952: roads matter, footpaths don't, and rivers are blue lines.",
  ],
  ["On walking slowly", "Speed is a choice we keep making without noticing. Try one walk a week with no destination and see what you notice."],
  ["Letters I never sent", "A drawer full of drafts and what they say about the person who wrote them."],
  ["The year of small rooms", "Living in three hundred square feet changed what I wanted. Fewer things, better light, a chair worth sitting in."],

  ["Why every app becomes a bank", "Payments, lending, deposits: the gravity of financial services pulls every software company in, one feature at a time."],
  [
    "The spreadsheet that runs the world",
    "Every big institution has one file nobody is allowed to touch. I went looking for them and found a lot of yellow cells.",
  ],
  ["Who actually holds your money", "A tour of the plumbing between your paycheck and your balance, with diagrams."],
  ["Interest rates, explained with sandwiches", "A lunch-counter model of how central banks move prices."],
  ["The hidden cost of free", "Nothing is free. Here is how to find the price tag on the services that say they are."],

  ["Notes on taste", "Taste is not a gift. It is a habit of paying attention, and it can be practiced like scales on a piano."],
  ["The books I abandoned this year", "And why quitting a book is a skill worth learning early."],
  ["Against the perfect playlist", "Shuffle is a philosophy. Let the next song surprise you."],
  ["Midnight is a genre", "Why so much of what we love was made late at night, by tired people with deadlines."],
  ["Rereading is the real reading", "The second time through a book is where it starts talking back."],

  [
    "What the city remembers",
    "Streets keep the shape of rivers that were buried a century ago. Follow a curve that makes no sense and you will often find water.",
  ],
  ["The bench is a political object", "Who a city lets sit down tells you who it is for."],
  ["In praise of the corner window", "The most generous square foot in architecture: light from two sides and a view of the street."],
  ["Parking lots are the new commons", "What happens to all that asphalt when the cars leave?"],
  ["How a bus shelter gets built", "Nineteen approvals for four walls and a roof. I followed one from sketch to bolts."],

  ["Reading a paper in fifteen minutes", "Abstract, figures, methods, then the discussion. Skip the introduction the first time."],
  ["Why replication is boring and vital", "The least glamorous work in science is the work that tells us what is true."],
  ["A tiny guide to error bars", "If they overlap, it does not mean what you think it means."],
  ["Lab notebook habits", "Date everything. Write what you expected before you look at the result."],
  ["The best figure I saw this month", "One chart, four colors, and a story you can read in five seconds."],

  ["A slow Sunday soup", "Onions for forty minutes, beans from dry, and bread you did not have to buy. Recipe inside."],
  ["Knife skills for impatient people", "Three cuts cover ninety percent of cooking. Practice those and ignore the rest."],
  ["The pantry, ranked", "Salt, good oil, lemons, and a jar of something fermented. Everything else is optional."],
  ["Rice, properly", "Rinse it, measure by weight, and leave the lid alone."],
  ["Cooking for one without sadness", "Make four portions, eat one, freeze three. Future you says thanks."],

  ["Primary sources for a month", "I tried reading only original documents for thirty days. Here is what changed."],
  ["How I take notes", "One file per topic, dated entries, and a weekly review that takes ten minutes."],
  ["The internet is a library with no librarians", "Finding things is easy. Knowing which things are good is the hard part."],
  ["Small software, large joy", "The best tools I use were written by one person who cared a lot."],
  ["A short defense of email", "It is slow, open, and nobody owns it. That is the point."],
];

const NOTES = [
  "Clearest explanation of this I've read.",
  "Great argument, a little long in the middle.",
  "Sent this to my whole team.",
  "I disagree with the ending but loved it.",
  "Short, sharp, and useful.",
  "Still thinking about this one.",
  null,
  null,
];

const HOUR = 3_600_000;

/** Small deterministic PRNG so the fixture is identical every run. */
function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 2 ** 32;
  };
}

export function buildDemo(now = Date.now()) {
  const rand = rng(42);
  const users = PEOPLE.map(([id, name, handle, bio], i) => ({
    id,
    name,
    email: id === "u_demo" ? DEMO_EMAIL : `${handle}@example.com`,
    handle,
    bio,
    createdAt: new Date(now - (60 - i) * 24 * HOUR).toISOString(),
  }));
  // Post i belongs to person floor(i / 5); spread from 2 hours to ~3 weeks old.
  const posts = POSTS.map(([title, body], i) => ({
    id: i + 1,
    user_id: users[Math.floor(i / 5)]!.id,
    title,
    body,
    created_at: now - (2 + ((i * 37) % 500)) * HOUR,
  }));
  const favourites = new Set([6, 12, 16, 21, 26, 31, 36]);
  const ratings: { user_id: string; post_id: number; stars: number; note: string | null; created_at: number }[] = [];
  for (const u of users.slice(1)) {
    for (const p of posts) {
      if (p.user_id === u.id || (rand() > 0.4 && !favourites.has(p.id))) continue;
      const base = favourites.has(p.id) ? 4 : 3;
      const stars = Math.min(5, Math.max(1, Math.round(base + rand() * 1.8 - 0.4)));
      ratings.push({
        user_id: u.id,
        post_id: p.id,
        stars,
        note: NOTES[Math.floor(rand() * NOTES.length)]!,
        created_at: now - Math.floor(rand() * 6 * 24 + 1) * HOUR,
      });
    }
  }
  // The demo user rates a few posts.
  for (const [post_id, stars] of [
    [6, 5],
    [16, 4],
    [31, 4],
  ] as const) {
    ratings.push({ user_id: "u_demo", post_id, stars, note: null, created_at: now - 30 * HOUR });
  }
  const follows = [
    ...["u_maya", "u_ben", "u_ines", "u_hana"].map((followee_id) => ({ follower_id: "u_demo", followee_id })),
    ...users.slice(1).map((u, i) => ({ follower_id: u.id, followee_id: users[1 + ((i + 1) % (users.length - 1))]!.id })),
    { follower_id: "u_maya", followee_id: "u_demo" },
  ];
  const collections = [
    { id: 1, user_id: "u_demo", name: "Read later", items: [6, 12, 21, 26] },
    { id: 2, user_id: "u_demo", name: "Cooking", items: [31, 33] },
    { id: 3, user_id: "u_maya", name: "Cities and walking", items: [8, 21, 22, 23, 24] },
    { id: 4, user_id: "u_ines", name: "On reading", items: [16, 17, 20, 36] },
  ];
  return { users, posts, ratings, follows, collections };
}

const q = (v: unknown) => (v == null ? "NULL" : typeof v === "number" ? String(v) : `'${String(v).replace(/'/g, "''")}'`);

/** SQL that wipes app data and inserts the demo set (one statement per line). */
export function demoSql(now = Date.now()) {
  const d = buildDemo(now);
  const ids = d.users.map((u) => q(u.id)).join(",");
  const out = [
    "DELETE FROM collection_item;",
    "DELETE FROM collection;",
    "DELETE FROM follow;",
    "DELETE FROM rating;",
    "DELETE FROM post;",
    `DELETE FROM session WHERE userId IN (${ids});`,
    `DELETE FROM account WHERE userId IN (${ids});`,
    `DELETE FROM "user" WHERE id IN (${ids});`,
    "DELETE FROM sqlite_sequence WHERE name IN ('post', 'collection');",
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
      `INSERT INTO post (id, user_id, title, body, created_at, updated_at) VALUES (${[p.id, p.user_id, p.title, p.body, p.created_at, p.created_at].map(q).join(", ")});`,
    );
  }
  for (const r of d.ratings) {
    out.push(
      `INSERT INTO rating (user_id, post_id, stars, note, created_at, updated_at) VALUES (${[r.user_id, r.post_id, r.stars, r.note, r.created_at, r.created_at].map(q).join(", ")});`,
    );
  }
  for (const f of d.follows)
    out.push(`INSERT OR IGNORE INTO follow (follower_id, followee_id, created_at) VALUES (${[f.follower_id, f.followee_id, now].map(q).join(", ")});`);
  for (const c of d.collections) {
    out.push(
      `INSERT INTO collection (id, user_id, name, created_at, updated_at) VALUES (${[c.id, c.user_id, c.name, now - 48 * HOUR, now - 48 * HOUR].map(q).join(", ")});`,
    );
    c.items.forEach((post_id, i) =>
      out.push(`INSERT INTO collection_item (collection_id, post_id, added_at) VALUES (${[c.id, post_id, now - (40 - i) * HOUR].map(q).join(", ")});`),
    );
  }
  return out.join("\n");
}
