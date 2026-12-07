CREATE TABLE IF NOT EXISTS wedding_wishes (
  id TEXT PRIMARY KEY NOT NULL,
  name TEXT NOT NULL CHECK (length(trim(name)) BETWEEN 1 AND 80),
  message TEXT NOT NULL CHECK (length(trim(message)) BETWEEN 1 AND 1000),
  sender_hash TEXT NOT NULL CHECK (length(sender_hash) = 64),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE INDEX IF NOT EXISTS wedding_wishes_created_idx
  ON wedding_wishes (created_at DESC, id DESC);
CREATE INDEX IF NOT EXISTS wedding_wishes_sender_created_idx
  ON wedding_wishes (sender_hash, created_at DESC);
