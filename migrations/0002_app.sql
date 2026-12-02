-- The blog: long-form posts (drafts, scheduled, published), likes, flat comments, follows
-- between authors, and full-text search. Times are ms since the epoch.

CREATE TABLE post (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id TEXT NOT NULL REFERENCES "user" (id) ON DELETE CASCADE,
  title TEXT NOT NULL CHECK (length(title) BETWEEN 1 AND 120),
  subtitle TEXT NOT NULL DEFAULT '' CHECK (length(subtitle) <= 200),
  body TEXT NOT NULL DEFAULT '' CHECK (length(body) <= 100000), -- Markdown
  cover_key TEXT,                     -- R2 key posts/<id>/<ver>, or NULL
  -- draft: only the author sees it. scheduled: published_at is in the future; the cron
  -- (src/server/cron.ts) flips it to published when that time comes. published: public.
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'scheduled', 'published')),
  published_at INTEGER,
  reading_minutes INTEGER NOT NULL DEFAULT 1,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  -- Kept exact by triggers below (D1 bills rows read; no per-row COUNT(*)s on hot paths).
  like_count INTEGER NOT NULL DEFAULT 0,
  comment_count INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX post_status_published_idx ON post (status, published_at DESC);
CREATE INDEX post_user_status_idx ON post (user_id, status, published_at DESC);

CREATE VIRTUAL TABLE post_fts USING fts5 (
  title, subtitle, body,
  tokenize = 'unicode61 remove_diacritics 2'
);
CREATE TRIGGER post_fts_ai AFTER INSERT ON post BEGIN
  INSERT INTO post_fts (rowid, title, subtitle, body) VALUES (new.id, new.title, new.subtitle, new.body);
END;
CREATE TRIGGER post_fts_ad AFTER DELETE ON post BEGIN
  DELETE FROM post_fts WHERE rowid = old.id;
END;
CREATE TRIGGER post_fts_au AFTER UPDATE OF title, subtitle, body ON post BEGIN
  DELETE FROM post_fts WHERE rowid = old.id;
  INSERT INTO post_fts (rowid, title, subtitle, body) VALUES (new.id, new.title, new.subtitle, new.body);
END;

-- One heart per person per post.
CREATE TABLE post_like (
  user_id TEXT NOT NULL REFERENCES "user" (id) ON DELETE CASCADE,
  post_id INTEGER NOT NULL REFERENCES post (id) ON DELETE CASCADE,
  created_at INTEGER NOT NULL,
  PRIMARY KEY (post_id, user_id)
);
CREATE INDEX post_like_user_idx ON post_like (user_id);
CREATE TRIGGER like_counter_ai AFTER INSERT ON post_like BEGIN
  UPDATE post SET like_count = like_count + 1 WHERE id = NEW.post_id;
END;
CREATE TRIGGER like_counter_ad AFTER DELETE ON post_like BEGIN
  UPDATE post SET like_count = like_count - 1 WHERE id = OLD.post_id;
END;

-- Flat comments under a post.
CREATE TABLE comment (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  post_id INTEGER NOT NULL REFERENCES post (id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES "user" (id) ON DELETE CASCADE,
  body TEXT NOT NULL CHECK (length(body) BETWEEN 1 AND 2000),
  created_at INTEGER NOT NULL
);
CREATE INDEX comment_post_idx ON comment (post_id, created_at);
CREATE INDEX comment_user_idx ON comment (user_id);
CREATE TRIGGER comment_counter_ai AFTER INSERT ON comment BEGIN
  UPDATE post SET comment_count = comment_count + 1 WHERE id = NEW.post_id;
END;
CREATE TRIGGER comment_counter_ad AFTER DELETE ON comment BEGIN
  UPDATE post SET comment_count = comment_count - 1 WHERE id = OLD.post_id;
END;

-- People follow authors.
CREATE TABLE follow (
  follower_id TEXT NOT NULL REFERENCES "user" (id) ON DELETE CASCADE,
  followee_id TEXT NOT NULL REFERENCES "user" (id) ON DELETE CASCADE,
  created_at INTEGER NOT NULL,
  PRIMARY KEY (follower_id, followee_id),
  CHECK (follower_id != followee_id)
);
CREATE INDEX follow_followee_idx ON follow (followee_id, created_at DESC);

-- Key/value app state: the generated auth secret, the last cron run.
CREATE TABLE app_meta (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);
