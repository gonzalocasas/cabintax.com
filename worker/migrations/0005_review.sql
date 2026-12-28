ALTER TABLE reports ADD COLUMN review_status TEXT NOT NULL DEFAULT 'new'
  CHECK (review_status IN ('new', 'reviewed', 'excluded'));

CREATE INDEX reports_review ON reports(review_status, submitted_at)
  WHERE report IS NOT NULL AND ready = 1;
