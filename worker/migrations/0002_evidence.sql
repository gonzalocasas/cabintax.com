ALTER TABLE reports ADD COLUMN photo_key TEXT;
ALTER TABLE reports ADD COLUMN payload_digest TEXT;
ALTER TABLE reports ADD COLUMN ready INTEGER NOT NULL DEFAULT 1;

CREATE INDEX reports_age ON reports(submitted_at);
CREATE INDEX reports_cleanup ON reports(submitted_at)
  WHERE report IS NULL AND photo_key IS NOT NULL;
