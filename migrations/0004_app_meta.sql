-- Key/value app state: the generated auth secret, the feed warm-up lock.
CREATE TABLE app_meta (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);
