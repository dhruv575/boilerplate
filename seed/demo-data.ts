/**
 * Tiny, deterministic fixture: 10 fictional publications, 60 articles, a few readers,
 * ratings, shelves and follows. Used by `bun run seed:demo` and by the tests.
 * Timestamps are relative to `now` so "New" and "this week" always have content.
 *
 * Demo login: demo@stxcks.local / stxcks-demo
 */

export const DEMO_PASSWORD_HASH =
  "11683790770214f3fdcf99fe078a546f:9d4f640207c3367fba9c0da5155a9e2e63acbc04094e889e746e9ee3c2a9e725e6b001498ba20939137bd19bd44679815851b4bc3e93f7078dcf024835a5cbde";

const PUBS = [
  ["field-notes", "Field Notes", "Maya Okafor", "Culture", "Dispatches on attention, walking and the long way round."],
  ["the-ledger", "The Ledger", "Ben Haddad", "Finance", "How money actually moves."],
  ["small-hours", "Small Hours", "Ines Albright", "Culture", "Notes on taste, books and late nights."],
  ["concrete", "Concrete", "Tomás Reyes", "Design", "Cities, buildings and the people in them."],
  ["compound", "Compound", "Priya Natarajan", "Finance", "Patient investing for normal people."],
  ["main-street-weekly", "Main Street Weekly", "Ruth Calloway", "Politics", "Local economies, local power."],
  ["source-code", "Source Code", "Sam Whitfield", "Technology", "Reading primary sources so you don't have to."],
  ["lab-notes", "Lab Notes", "Dr. Ada Kim", "Science", "What the new papers actually say."],
  ["second-half", "Second Half", "Marcus Bell", "Sports", "The games behind the game."],
  ["slow-kitchen", "Slow Kitchen", "Hana Mori", "Food", "Cooking without hurry."],
];

const TITLES = {
  "field-notes": [
    [
      "The case for boring infrastructure",
      "The most important systems in your life were built to be ignored. Water mains, payment rails, the DNS server your phone asked a question a few seconds ago.",
    ],
    ["Mountains, margins, and the long walk home", "A dispatch from three weeks on foot, and what it taught me about attention."],
    ["What a map leaves out", "Every map is an argument. Here is the one my county has been making since 1952."],
    ["On walking slowly", "Speed is a choice we keep making without noticing."],
    ["Letters I never sent", "A drawer full of drafts and what they say about the person who wrote them."],
    ["The year of small rooms", "Living in 300 square feet changed what I wanted."],
  ],
  "the-ledger": [
    ["Why every startup becomes a bank", "Payments, lending, deposits: the gravity of financial services pulls every software company in."],
    ["The spreadsheet that runs the world", "Every big institution has one file nobody is allowed to touch. I went looking for them."],
    ["Who actually holds your money", "A tour of the plumbing between your paycheck and your balance."],
    ["Interest rates, explained with sandwiches", "A lunch-counter model of the Federal Reserve."],
    ["The hidden cost of free checking", "Nothing is free, and overdraft fees are not an accident."],
    ["A short history of the credit score", "Three numbers that decide where you live."],
  ],
  "small-hours": [
    ["Notes on taste, part two", "Taste is not a gift. It is a habit of paying attention, and it can be practiced."],
    ["The books I abandoned this year", "And why quitting a book is a skill."],
    ["Against the perfect playlist", "Shuffle is a philosophy."],
    ["Midnight is a genre", "Why so much of what we love was made late at night."],
    ["Rereading is the real reading", "The second time through a book is where it starts talking back."],
    ["A defense of minor poets", "Small voices, large rooms."],
  ],
  concrete: [
    ["What the city remembers", "Streets keep the shape of rivers that were buried a century ago."],
    ["The bench is a political object", "Who a city lets sit down tells you who it is for."],
    ["In praise of the corner window", "The most generous square foot in architecture."],
    ["Parking lots are the new commons", "What happens when the cars leave."],
    ["Stairs, ranked", "An unscientific survey of the public stairways of five cities."],
    ["How a bus shelter gets built", "Nineteen approvals for four walls and a roof."],
  ],
  compound: [
    ["A field guide to index funds", "Everything you need to know, and nothing you don't."],
    ["The most boring portfolio wins", "Twenty years of data say the same thing."],
    ["What to do when the market drops", "Mostly nothing. Here is how to do nothing well."],
    ["Fees are a tax you choose", "One percent sounds small. It is not."],
    ["Your first $1,000", "Where it should go, in order."],
    ["Rebalancing without drama", "A once-a-year ritual that takes ten minutes."],
  ],
  "main-street-weekly": [
    [
      "The quiet economics of the corner store",
      "Margins are thin, but the real business is trust, credit, and knowing which regulars will pay you back on Friday.",
    ],
    ["Who runs your town council", "Spoiler: whoever shows up."],
    ["The diner index", "What the price of coffee says about a local economy."],
    ["When the factory closed", "Ten years later, a town takes stock."],
    ["Zoning is destiny", "The most powerful document you have never read."],
    ["The last hardware store", "Why it survived when the others did not."],
  ],
  "source-code": [
    [
      "I tried to read only primary sources for a month",
      "It was slower, stranger, and much better than I expected. Here is what changed about how I read the news.",
    ],
    ["How to read a court filing", "A ten-minute guide to the documents journalists summarize."],
    ["The footnote that changed the story", "Always read the appendix."],
    ["Your phone's terms of service, annotated", "We read all 40,000 words."],
    ["Reading a budget like a novel", "Characters, plot and a twist on page 312."],
    ["The archive is the story", "Notes from a week in a county records office."],
  ],
  "lab-notes": [
    ["What the new sleep studies actually say", "Less certainty than the headlines suggest, and one finding that holds up."],
    ["Peer review, explained", "How a paper gets from lab to journal, and where it can go wrong."],
    ["Why replication matters", "Half of a famous field could not reproduce its results."],
    ["The microbiome hype cycle", "Real science, inflated claims."],
    ["How to read a chart in a paper", "Axes, error bars and what to ignore."],
    ["Small studies, big headlines", "A field guide to sample sizes."],
  ],
  "second-half": [
    ["The analytics revolution came for the bench", "How data changed who gets substituted and when."],
    ["Why home advantage is shrinking", "Empty stadiums taught us something."],
    ["The best pass is the one before the assist", "Hidden value in the box score."],
    ["Scouting with spreadsheets", "A week with a minor-league data team."],
    ["The art of the timeout", "When to stop the clock, by the numbers."],
    ["What makes a dynasty", "Luck, money and a little genius."],
  ],
  "slow-kitchen": [
    ["Braise everything this winter", "One technique, ten dinners."],
    ["The case for a cheap knife", "Sharpness beats price."],
    ["Bread on a weeknight", "A no-knead loaf that fits around work."],
    ["Stock is a habit, not a recipe", "Freeze the scraps and thank yourself later."],
    ["Learning to taste salt", "The most important skill in the kitchen."],
    ["One pot, four ways", "Beans as a weekly ritual."],
  ],
};

const USERS = [
  ["u_demo", "Demo Reader", "demo@stxcks.local", "demo"],
  ["u_priya", "Priya", "priya@stxcks.local", "priya"],
  ["u_sam", "Sam", "sam@stxcks.local", "sam"],
  ["u_jo", "Jo Martin", "jo@stxcks.local", "jo"],
  ["u_lee", "Lee Park", "lee@stxcks.local", "lee"],
  ["u_noor", "Noor", "noor@stxcks.local", "noor"],
];

const NOTES = [
  "The section on payment rails is the clearest explanation I've read.",
  "Great argument, a little long in the middle.",
  "Sent this to my whole team.",
  "I disagree with the ending but loved the reporting.",
  "Short, sharp, and useful.",
  "Reread it twice. Still thinking about it.",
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
  const publications = PUBS.map(([slug, name, author, category, description], i) => ({
    id: i + 1,
    slug,
    name,
    author,
    category,
    description,
    url: `https://${slug.replace(/-/g, "")}.example.com`,
  }));

  const articles: {
    id: number;
    publication_id: number;
    guid: string;
    title: string;
    subtitle: string;
    url: string;
    author: string;
    published_at: number;
    excerpt: string;
  }[] = [];
  // Spread posts from 2 hours ago to ~5 weeks ago; first two of the follows are fresh.
  const ages = [30, 50, 120, 200, 260, 330, 420, 520, 640, 800, 900, 1000];
  publications.forEach((p, pi) => {
    TITLES[p.slug as keyof typeof TITLES].forEach(([title, excerpt], ai) => {
      const age = ages[(pi + ai * 3) % ages.length] + ai * 24 + pi;
      articles.push({
        id: articles.length + 1,
        publication_id: p.id,
        guid: `demo-${p.slug}-${ai}`,
        title,
        subtitle: excerpt,
        url: `${p.url}/p/${title
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, "-")
          .replace(/^-|-$/g, "")}`,
        author: p.author,
        published_at: now - age * HOUR,
        excerpt,
      });
    });
  });
  // Make the mockup's two "New" posts the freshest.
  const fresh = (t: string, h: number) => {
    const a = articles.find((x) => x.title === t);
    if (a) a.published_at = now - h * HOUR;
  };
  fresh("The quiet economics of the corner store", 2);
  fresh("I tried to read only primary sources for a month", 5);
  fresh("Mountains, margins, and the long walk home", 26);
  fresh("The spreadsheet that runs the world", 50);

  const users = USERS.map(([id, name, email, handle], i) => ({
    id,
    name,
    email,
    handle,
    createdAt: new Date(now - (60 - i) * 24 * HOUR).toISOString(),
  }));

  // Everyone except the demo user rates a spread of articles; favourites get higher stars.
  const favourites = new Set([1, 7, 13, 19, 25, 2, 8]);
  const ratings: { user_id: string; article_id: number; stars: number; note: string | null; created_at: number }[] = [];
  for (const u of users.slice(1)) {
    for (const a of articles) {
      if (rand() > 0.45 && !favourites.has(a.id)) continue;
      const base = favourites.has(a.id) ? 4 : 3;
      const stars = Math.min(5, Math.max(1, Math.round(base + rand() * 1.8 - 0.4)));
      ratings.push({
        user_id: u.id,
        article_id: a.id,
        stars,
        note: NOTES[Math.floor(rand() * NOTES.length)],
        created_at: now - Math.floor(rand() * 6 * 24) * HOUR - HOUR,
      });
    }
  }
  // The demo reader: a few ratings and shelves.
  const demoRated = [
    [13, 5],
    [25, 4],
    [3, 4],
  ];
  for (const [article_id, stars] of demoRated) {
    ratings.push({ user_id: "u_demo", article_id, stars, note: null, created_at: now - 30 * HOUR });
  }
  const shelves = [
    ...demoRated.map(([article_id]) => ({ user_id: "u_demo", article_id, status: "read" })),
    { user_id: "u_demo", article_id: 2, status: "read" },
    { user_id: "u_demo", article_id: 31, status: "want" },
    { user_id: "u_demo", article_id: 37, status: "want" },
    { user_id: "u_demo", article_id: 44, status: "shelved" },
    ...ratings.filter((r) => r.user_id !== "u_demo").map((r) => ({ user_id: r.user_id, article_id: r.article_id, status: "read" })),
  ];
  const follows = ["field-notes", "the-ledger", "main-street-weekly", "source-code", "concrete", "lab-notes"].map((slug) => ({
    user_id: "u_demo",
    publication_id: publications.find((p) => p.slug === slug)!.id,
  }));

  return { publications, articles, users, ratings, shelves, follows };
}

const q = (v: unknown) => (v == null ? "NULL" : typeof v === "number" ? String(v) : `'${String(v).replace(/'/g, "''")}'`);

/** SQL that wipes app data and inserts the fixture. */
export function demoSql(now = Date.now()) {
  const d = buildDemo(now);
  const out = [
    "DELETE FROM follow;",
    "DELETE FROM shelf;",
    "DELETE FROM rating;",
    "DELETE FROM article;",
    "DELETE FROM publication;",
    `DELETE FROM session WHERE userId IN (${d.users.map((u) => q(u.id)).join(",")});`,
    `DELETE FROM account WHERE userId IN (${d.users.map((u) => q(u.id)).join(",")});`,
    `DELETE FROM "user" WHERE id IN (${d.users.map((u) => q(u.id)).join(",")});`,
  ];
  for (const p of d.publications) {
    out.push(
      `INSERT INTO publication (id, slug, name, author, description, url, category, last_polled_at) VALUES (${[p.id, p.slug, p.name, p.author, p.description, p.url, p.category, now].map(q).join(", ")});`,
    );
  }
  for (const a of d.articles) {
    out.push(
      `INSERT INTO article (id, publication_id, guid, title, subtitle, url, author, published_at, excerpt) VALUES (${[a.id, a.publication_id, a.guid, a.title, a.subtitle, a.url, a.author, a.published_at, a.excerpt].map(q).join(", ")});`,
    );
  }
  for (const u of d.users) {
    out.push(
      `INSERT INTO "user" (id, name, email, emailVerified, handle, createdAt, updatedAt) VALUES (${[u.id, u.name, u.email, 1, u.handle, u.createdAt, u.createdAt].map(q).join(", ")});`,
    );
  }
  out.push(
    `INSERT INTO account (id, accountId, providerId, userId, password, createdAt, updatedAt) VALUES ('acct_demo', 'u_demo', 'credential', 'u_demo', ${q(DEMO_PASSWORD_HASH)}, ${q(d.users[0].createdAt)}, ${q(d.users[0].createdAt)});`,
  );
  for (const r of d.ratings) {
    out.push(
      `INSERT INTO rating (user_id, article_id, stars, note, created_at, updated_at) VALUES (${[r.user_id, r.article_id, r.stars, r.note, r.created_at, r.created_at].map(q).join(", ")});`,
    );
  }
  for (const s of d.shelves) {
    out.push(`INSERT OR IGNORE INTO shelf (user_id, article_id, status, updated_at) VALUES (${[s.user_id, s.article_id, s.status, now].map(q).join(", ")});`);
  }
  for (const f of d.follows) {
    out.push(`INSERT INTO follow (user_id, publication_id, created_at) VALUES (${[f.user_id, f.publication_id, now].map(q).join(", ")});`);
  }
  out.push("UPDATE shelf SET saved_at = updated_at WHERE status = 'want' AND saved_at IS NULL;");
  return out.join("\n");
}

/* ------------------------------------------------------------------ */
/* Real-data demo: used by `bun run seed:demo` after `bun run seed`.   */
/* Keeps the real catalog, removes the fixture publications, and adds  */
/* the same demo readers following well-known real publications.      */
/* ------------------------------------------------------------------ */

export const REAL_FOLLOWS = [
  "noahpinion",
  "astralcodexten",
  "construction-physics",
  "notboring",
  "lennysnewsletter",
  "experimental-history",
  "oneusefulthing",
  "understandingai",
];
/** Extra well-known publications whose recent posts other readers rate. */
export const REAL_POPULAR = [...REAL_FOLLOWS, "thefp", "paulkrugman", "theovershoot", "adamtooze", "yourlocalepidemiologist", "sinocism"];

/**
 * @param {{id:number, slug:string}[]} recent recent articles (with covers) from REAL_POPULAR, newest first
 */
export function realDemoSql(recent: { id: number; slug: string }[], now = Date.now()) {
  const rand = rng(7);
  const ids = USERS.map(([id]) => q(id)).join(",");
  const out = [
    `DELETE FROM publication WHERE url LIKE '%.example.com';`,
    `DELETE FROM rating WHERE user_id IN (${ids});`,
    `DELETE FROM shelf WHERE user_id IN (${ids});`,
    `DELETE FROM follow WHERE user_id IN (${ids});`,
    `DELETE FROM session WHERE userId IN (${ids});`,
    `DELETE FROM account WHERE userId IN (${ids});`,
    `DELETE FROM "user" WHERE id IN (${ids});`,
  ];
  USERS.forEach(([id, name, email, handle], i) => {
    const created = new Date(now - (60 - i) * 24 * HOUR).toISOString();
    out.push(
      `INSERT INTO "user" (id, name, email, emailVerified, handle, createdAt, updatedAt) VALUES (${[id, name, email, 1, handle, created, created].map(q).join(", ")});`,
    );
  });
  const created = new Date(now - 60 * 24 * HOUR).toISOString();
  out.push(
    `INSERT INTO account (id, accountId, providerId, userId, password, createdAt, updatedAt) VALUES ('acct_demo', 'u_demo', 'credential', 'u_demo', ${q(DEMO_PASSWORD_HASH)}, ${q(created)}, ${q(created)});`,
  );
  out.push(
    `INSERT INTO follow (user_id, publication_id, created_at) SELECT 'u_demo', id, ${now} FROM publication WHERE slug IN (${REAL_FOLLOWS.map(q).join(",")});`,
  );

  // Other readers rate up to ~2 recent posts per publication, so "Top this week" is real.
  const perPub = new Map<string, number>();
  const picked = recent.filter((a) => {
    const n = perPub.get(a.slug) ?? 0;
    if (n >= 2) return false;
    perPub.set(a.slug, n + 1);
    return true;
  });
  picked.forEach((a, i) => {
    for (const [uid] of USERS.slice(1)) {
      if (rand() > 0.75) continue;
      const base = i < 6 ? 4.4 : 3.6;
      const stars = Math.min(5, Math.max(1, Math.round(base + rand() * 1.2 - 0.5)));
      const note = NOTES[Math.floor(rand() * NOTES.length)];
      const at = now - Math.floor(rand() * 5 * 24 + 1) * HOUR;
      out.push(
        `INSERT OR REPLACE INTO rating (user_id, article_id, stars, note, created_at, updated_at) VALUES (${[uid, a.id, stars, note, at, at].map(q).join(", ")});`,
      );
      out.push(`INSERT OR REPLACE INTO shelf (user_id, article_id, status, updated_at) VALUES (${[uid, a.id, "read", at].map(q).join(", ")});`);
    }
  });
  // The demo reader: a few ratings, a want list.
  picked.slice(0, 3).forEach((a, i) => {
    const at = now - (20 + i) * HOUR;
    out.push(
      `INSERT OR REPLACE INTO rating (user_id, article_id, stars, note, created_at, updated_at) VALUES (${["u_demo", a.id, [5, 4, 4][i], null, at, at].map(q).join(", ")});`,
    );
    out.push(`INSERT OR REPLACE INTO shelf (user_id, article_id, status, updated_at) VALUES (${["u_demo", a.id, "read", at].map(q).join(", ")});`);
  });
  picked.slice(3, 7).forEach((a) => {
    out.push(`INSERT OR REPLACE INTO shelf (user_id, article_id, status, updated_at) VALUES (${["u_demo", a.id, "want", now].map(q).join(", ")});`);
  });
  out.push("UPDATE shelf SET saved_at = updated_at WHERE status = 'want' AND saved_at IS NULL;");
  return out.join("\n");
}
