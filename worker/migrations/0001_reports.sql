CREATE TABLE IF NOT EXISTS reports (
  receipt_digest TEXT PRIMARY KEY,
  submitted_at INTEGER NOT NULL DEFAULT (unixepoch()),
  consent_version INTEGER NOT NULL,
  report TEXT CHECK (report IS NULL OR json_valid(report))
);
