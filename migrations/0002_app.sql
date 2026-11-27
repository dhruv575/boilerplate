-- Stacks catalog + reader state. Metadata only: never store article bodies.
CREATE TABLE publication (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  slug TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  author TEXT,
  description TEXT,
  url TEXT NOT NULL UNIQUE,          -- canonical base URL, e.g. https://www.noahpinion.blog
  category TEXT NOT NULL DEFAULT 'Culture',
  image TEXT,
  last_polled_at INTEGER,            -- ms epoch
  created_at INTEGER NOT NULL DEFAULT (unixepoch() * 1000)
);
CREATE INDEX publication_category_idx ON publication (category);

CREATE TABLE article (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  publication_id INTEGER NOT NULL REFERENCES publication (id) ON DELETE CASCADE,
  guid TEXT NOT NULL UNIQUE,
  title TEXT NOT NULL,
  subtitle TEXT,
  url TEXT NOT NULL,
  author TEXT,
  published_at INTEGER NOT NULL,     -- ms epoch
  excerpt TEXT,                      -- <= 300 chars
  cover_url TEXT,                    -- original image URL from the feed
  cover_key TEXT,                    -- R2 key once cached
  created_at INTEGER NOT NULL DEFAULT (unixepoch() * 1000)
);
CREATE INDEX article_pub_date_idx ON article (publication_id, published_at DESC);
CREATE INDEX article_date_idx ON article (published_at DESC);

CREATE VIRTUAL TABLE article_fts USING fts5 (
  title, subtitle, author, publication,
  tokenize = 'unicode61 remove_diacritics 2'
);

CREATE TRIGGER article_ai AFTER INSERT ON article BEGIN
  INSERT INTO article_fts (rowid, title, subtitle, author, publication)
  VALUES (new.id, new.title, coalesce(new.subtitle, ''), coalesce(new.author, ''),
          (SELECT name FROM publication WHERE id = new.publication_id));
END;
CREATE TRIGGER article_ad AFTER DELETE ON article BEGIN
  DELETE FROM article_fts WHERE rowid = old.id;
END;
CREATE TRIGGER article_au AFTER UPDATE OF title, subtitle, author ON article BEGIN
  DELETE FROM article_fts WHERE rowid = old.id;
  INSERT INTO article_fts (rowid, title, subtitle, author, publication)
  VALUES (new.id, new.title, coalesce(new.subtitle, ''), coalesce(new.author, ''),
          (SELECT name FROM publication WHERE id = new.publication_id));
END;

CREATE TABLE rating (
  user_id TEXT NOT NULL REFERENCES "user" (id) ON DELETE CASCADE,
  article_id INTEGER NOT NULL REFERENCES article (id) ON DELETE CASCADE,
  stars INTEGER NOT NULL CHECK (stars BETWEEN 1 AND 5),
  note TEXT CHECK (note IS NULL OR length(note) <= 280),
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  PRIMARY KEY (user_id, article_id)
);
CREATE INDEX rating_article_idx ON rating (article_id, created_at DESC);
CREATE INDEX rating_created_idx ON rating (created_at DESC);

CREATE TABLE shelf (
  user_id TEXT NOT NULL REFERENCES "user" (id) ON DELETE CASCADE,
  article_id INTEGER NOT NULL REFERENCES article (id) ON DELETE CASCADE,
  status TEXT NOT NULL CHECK (status IN ('want', 'read', 'shelved')),
  updated_at INTEGER NOT NULL,
  PRIMARY KEY (user_id, article_id)
);
CREATE INDEX shelf_user_status_idx ON shelf (user_id, status, updated_at DESC);

CREATE TABLE follow (
  user_id TEXT NOT NULL REFERENCES "user" (id) ON DELETE CASCADE,
  publication_id INTEGER NOT NULL REFERENCES publication (id) ON DELETE CASCADE,
  created_at INTEGER NOT NULL,
  PRIMARY KEY (user_id, publication_id)
);
CREATE INDEX follow_pub_idx ON follow (publication_id);
