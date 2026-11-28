-- Denormalized counters and columns for the hot read paths (see docs/audit/queries.md).
-- D1 bills rows read: correlated COUNT(*)s over ratings/articles per row and COUNT(*) over
-- whole tables were the bulk of every Discover view. Triggers keep these exact on every write;
-- the live tables stay the source of truth (backfilled below, re-derivable any time).

ALTER TABLE article ADD COLUMN rating_count INTEGER NOT NULL DEFAULT 0;
ALTER TABLE article ADD COLUMN rating_sum INTEGER NOT NULL DEFAULT 0;
ALTER TABLE article ADD COLUMN category TEXT;
ALTER TABLE publication ADD COLUMN article_count INTEGER NOT NULL DEFAULT 0;
ALTER TABLE publication ADD COLUMN rating_count INTEGER NOT NULL DEFAULT 0;
ALTER TABLE publication ADD COLUMN follower_count INTEGER NOT NULL DEFAULT 0;
ALTER TABLE publication ADD COLUMN last_published_at INTEGER;

CREATE TABLE counter (
  name TEXT PRIMARY KEY,
  n INTEGER NOT NULL DEFAULT 0
);

-- Backfill.
UPDATE article SET
  rating_count = (SELECT count(*) FROM rating r WHERE r.article_id = article.id),
  rating_sum = coalesce((SELECT sum(stars) FROM rating r WHERE r.article_id = article.id), 0),
  category = (SELECT category FROM publication p WHERE p.id = article.publication_id);
UPDATE publication SET
  article_count = (SELECT count(*) FROM article a WHERE a.publication_id = publication.id),
  rating_count = (SELECT coalesce(sum(a.rating_count), 0) FROM article a WHERE a.publication_id = publication.id),
  follower_count = (SELECT count(*) FROM follow f WHERE f.publication_id = publication.id),
  last_published_at = (SELECT max(published_at) FROM article a WHERE a.publication_id = publication.id);
INSERT INTO counter (name, n) VALUES
  ('publications', (SELECT count(*) FROM publication)),
  ('articles', (SELECT count(*) FROM article));

-- Indexes for the rewritten queries.
CREATE INDEX article_category_date_idx ON article (category, published_at DESC);
CREATE INDEX article_rated_idx ON article (id) WHERE rating_count > 0;
CREATE INDEX publication_popular_idx ON publication (follower_count DESC, rating_count DESC, id);
CREATE INDEX publication_rated_idx ON publication (rating_count DESC, name);
CREATE INDEX publication_category_rated_idx ON publication (category, rating_count DESC, name);
CREATE INDEX publication_polled_idx ON publication (last_polled_at);

-- Ratings -> article and publication counters.
CREATE TRIGGER rating_counter_ai AFTER INSERT ON rating BEGIN
  UPDATE article SET rating_count = rating_count + 1, rating_sum = rating_sum + NEW.stars WHERE id = NEW.article_id;
  UPDATE publication SET rating_count = rating_count + 1 WHERE id = (SELECT publication_id FROM article WHERE id = NEW.article_id);
END;
CREATE TRIGGER rating_counter_ad AFTER DELETE ON rating BEGIN
  UPDATE article SET rating_count = rating_count - 1, rating_sum = rating_sum - OLD.stars WHERE id = OLD.article_id;
  UPDATE publication SET rating_count = rating_count - 1 WHERE id = (SELECT publication_id FROM article WHERE id = OLD.article_id);
END;
CREATE TRIGGER rating_counter_au AFTER UPDATE OF stars ON rating BEGIN
  UPDATE article SET rating_sum = rating_sum - OLD.stars + NEW.stars WHERE id = NEW.article_id;
END;

-- Articles -> publication counters, the article's category copy, global totals.
CREATE TRIGGER article_counter_ai AFTER INSERT ON article BEGIN
  UPDATE article SET category = (SELECT category FROM publication WHERE id = NEW.publication_id) WHERE id = NEW.id;
  UPDATE publication SET article_count = article_count + 1,
    last_published_at = max(coalesce(last_published_at, 0), NEW.published_at) WHERE id = NEW.publication_id;
  UPDATE counter SET n = n + 1 WHERE name = 'articles';
END;
CREATE TRIGGER article_counter_ad AFTER DELETE ON article BEGIN
  -- Recount ratings exactly: cascaded rating deletes can't find this article's publication.
  UPDATE publication SET article_count = article_count - 1,
    rating_count = (SELECT count(*) FROM rating r JOIN article a ON a.id = r.article_id WHERE a.publication_id = OLD.publication_id)
    WHERE id = OLD.publication_id;
  UPDATE counter SET n = n - 1 WHERE name = 'articles';
END;
CREATE TRIGGER publication_category_au AFTER UPDATE OF category ON publication BEGIN
  UPDATE article SET category = NEW.category WHERE publication_id = NEW.id;
END;
CREATE TRIGGER publication_counter_ai AFTER INSERT ON publication BEGIN
  UPDATE counter SET n = n + 1 WHERE name = 'publications';
END;
CREATE TRIGGER publication_counter_ad AFTER DELETE ON publication BEGIN
  UPDATE counter SET n = n - 1 WHERE name = 'publications';
END;

-- Follows -> publication.follower_count.
CREATE TRIGGER follow_counter_ai AFTER INSERT ON follow BEGIN
  UPDATE publication SET follower_count = follower_count + 1 WHERE id = NEW.publication_id;
END;
CREATE TRIGGER follow_counter_ad AFTER DELETE ON follow BEGIN
  UPDATE publication SET follower_count = follower_count - 1 WHERE id = OLD.publication_id;
END;
