-- Friends: request -> accept (mutual). One row per unordered pair (user_lo < user_hi), so a
-- pair can never have two rows. Decline, cancel and remove delete the row.
CREATE TABLE friendship (
  user_lo TEXT NOT NULL REFERENCES "user" (id) ON DELETE CASCADE,
  user_hi TEXT NOT NULL REFERENCES "user" (id) ON DELETE CASCADE,
  requester TEXT NOT NULL,
  addressee TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('pending', 'accepted')),
  created_at INTEGER NOT NULL,
  accepted_at INTEGER,
  -- When the addressee first saw the pending request in their inbox (drives the badge).
  seen_at INTEGER,
  PRIMARY KEY (user_lo, user_hi),
  CHECK (user_lo < user_hi),
  CHECK ((requester = user_lo AND addressee = user_hi) OR (requester = user_hi AND addressee = user_lo))
);
-- Friends of X: PK prefix (user_lo = X) + this index (user_hi = X).
CREATE INDEX friendship_hi_idx ON friendship (user_hi, status);
-- Incoming requests, unseen badge.
CREATE INDEX friendship_addressee_idx ON friendship (addressee, status, created_at DESC);
-- Outgoing requests and the send rate limit.
CREATE INDEX friendship_requester_idx ON friendship (requester, status, created_at DESC);

-- Friends' recent ratings (Discover strip), profile activity.
CREATE INDEX rating_user_created_idx ON rating (user_id, created_at DESC);
