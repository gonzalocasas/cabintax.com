CREATE UNIQUE INDEX reports_photo_key ON reports(photo_key) WHERE photo_key IS NOT NULL;
CREATE INDEX reports_incomplete ON reports(submitted_at) WHERE ready = 0 AND report IS NOT NULL;
