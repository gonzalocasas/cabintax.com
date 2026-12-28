ALTER TABLE reports ADD COLUMN complaint_stage TEXT
  CHECK (complaint_stage IN ('draft', 'filed', 'response', 'closed'));
ALTER TABLE reports ADD COLUMN details_needed TEXT
  CHECK (details_needed IN ('fare', 'charge', 'measurement', 'evidence'));
ALTER TABLE reports ADD COLUMN contact_email TEXT;
ALTER TABLE reports ADD COLUMN notification_state TEXT
  CHECK (notification_state IN ('sending', 'sent', 'failed'));
