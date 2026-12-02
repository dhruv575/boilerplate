-- The social core: posts people write, ratings (1-5 stars + optional note), collections of
-- posts, follows between people, and full-text search. Times are ms since the epoch.

CREATE TABLE post (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id TEXT NOT NULL REFERENCES "user" (id) ON DELETE CASCADE,
  title TEXT NOT NULL CHECK (length(title) BETWEEN 1 AND 120),
  body TEXT NOT NULL DEFAULT '' CHECK (length(body) <= 5000),
  image_key TEXT,                     -- R2 key under posts/<id>/<ver>, or NULL
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  -- Kept exact by triggers below (D1 bills rows read; no per-row COUNT(*)s on hot paths).
  rating_count INTEGER NOT NULL DEFAULT 0,
  rating_sum INTEGER NOT NULL DEFAULT 0,
  -- Recomputed by the cron (src/server/cron.ts): recent ratings, decayed by age.
  trending REAL NOT NULL DEFAULT 0
);
CREATE INDEX post_created_idx ON post (created_at DESC);
CREATE INDEX post_user_created_idx ON post (user_id, created_at DESC);
CREATE INDEX post_trending_idx ON post (trending DESC, created_at DESC);

CREATE VIRTUAL TABLE post_fts USING fts5 (
  title, body, author,
  tokenize = 'unicode61 remove_diacritics 2'
);
CREATE TRIGGER post_fts_ai AFTER INSERT ON post BEGIN
  INSERT INTO post_fts (rowid, title, body, author)
  VALUES (new.id, new.title, new.body, (SELECT name FROM "user" WHERE id = new.user_id));
END;
CREATE TRIGGER post_fts_ad AFTER DELETE ON post BEGIN
  DELETE FROM post_fts WHERE rowid = old.id;
END;
CREATE TRIGGER post_fts_au AFTER UPDATE OF title, body ON post BEGIN
  DELETE FROM post_fts WHERE rowid = old.id;
  INSERT INTO post_fts (rowid, title, body, author)
  VALUES (new.id, new.title, new.body, (SELECT name FROM "user" WHERE id = new.user_id));
END;

CREATE TABLE rating (
  user_id TEXT NOT NULL REFERENCES "user" (id) ON DELETE CASCADE,
  post_id INTEGER NOT NULL REFERENCES post (id) ON DELETE CASCADE,
  stars INTEGER NOT NULL CHECK (stars BETWEEN 1 AND 5),
  note TEXT CHECK (note IS NULL OR length(note) <= 280),
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  PRIMARY KEY (user_id, post_id)
);
CREATE INDEX rating_post_idx ON rating (post_id, created_at DESC);
CREATE INDEX rating_created_idx ON rating (created_at DESC);
CREATE INDEX rating_user_created_idx ON rating (user_id, updated_at DESC);

CREATE TRIGGER rating_counter_ai AFTER INSERT ON rating BEGIN
  UPDATE post SET rating_count = rating_count + 1, rating_sum = rating_sum + NEW.stars WHERE id = NEW.post_id;
END;
CREATE TRIGGER rating_counter_ad AFTER DELETE ON rating BEGIN
  UPDATE post SET rating_count = rating_count - 1, rating_sum = rating_sum - OLD.stars WHERE id = OLD.post_id;
END;
CREATE TRIGGER rating_counter_au AFTER UPDATE OF stars ON rating BEGIN
  UPDATE post SET rating_sum = rating_sum - OLD.stars + NEW.stars WHERE id = NEW.post_id;
END;

-- People follow people.
CREATE TABLE follow (
  follower_id TEXT NOT NULL REFERENCES "user" (id) ON DELETE CASCADE,
  followee_id TEXT NOT NULL REFERENCES "user" (id) ON DELETE CASCADE,
  created_at INTEGER NOT NULL,
  PRIMARY KEY (follower_id, followee_id),
  CHECK (follower_id != followee_id)
);
CREATE INDEX follow_followee_idx ON follow (followee_id, created_at DESC);

-- Named, public collections of posts.
CREATE TABLE collection (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id TEXT NOT NULL REFERENCES "user" (id) ON DELETE CASCADE,
  name TEXT NOT NULL CHECK (length(name) BETWEEN 1 AND 60),
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  item_count INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX collection_user_idx ON collection (user_id, updated_at DESC);

CREATE TABLE collection_item (
  collection_id INTEGER NOT NULL REFERENCES collection (id) ON DELETE CASCADE,
  post_id INTEGER NOT NULL REFERENCES post (id) ON DELETE CASCADE,
  added_at INTEGER NOT NULL,
  PRIMARY KEY (collection_id, post_id)
);
CREATE INDEX collection_item_added_idx ON collection_item (collection_id, added_at DESC);
CREATE INDEX collection_item_post_idx ON collection_item (post_id);

CREATE TRIGGER collection_item_ai AFTER INSERT ON collection_item BEGIN
  UPDATE collection SET item_count = item_count + 1, updated_at = NEW.added_at WHERE id = NEW.collection_id;
END;
CREATE TRIGGER collection_item_ad AFTER DELETE ON collection_item BEGIN
  UPDATE collection SET item_count = item_count - 1 WHERE id = OLD.collection_id;
END;

-- Global totals for the feed header (no COUNT(*) over whole tables per view).
CREATE TABLE counter (
  name TEXT PRIMARY KEY,
  n INTEGER NOT NULL DEFAULT 0
);
INSERT INTO counter (name, n) VALUES ('posts', 0), ('people', 0);
CREATE TRIGGER post_counter_ai AFTER INSERT ON post BEGIN
  UPDATE counter SET n = n + 1 WHERE name = 'posts';
END;
CREATE TRIGGER post_counter_ad AFTER DELETE ON post BEGIN
  UPDATE counter SET n = n - 1 WHERE name = 'posts';
END;
CREATE TRIGGER user_counter_ai AFTER INSERT ON "user" BEGIN
  UPDATE counter SET n = n + 1 WHERE name = 'people';
END;
CREATE TRIGGER user_counter_ad AFTER DELETE ON "user" BEGIN
  UPDATE counter SET n = n - 1 WHERE name = 'people';
END;

-- Key/value app state: the generated auth secret, the last trending run.
CREATE TABLE app_meta (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);
