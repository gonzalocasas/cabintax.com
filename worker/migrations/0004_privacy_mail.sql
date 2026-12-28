CREATE TABLE privacy_mail (
  id TEXT PRIMARY KEY,
  received_at INTEGER NOT NULL DEFAULT (unixepoch()),
  sender TEXT NOT NULL,
  subject TEXT NOT NULL,
  message_id TEXT,
  status TEXT NOT NULL DEFAULT 'new' CHECK (status IN ('new', 'working', 'resolved'))
);

CREATE INDEX privacy_mail_queue ON privacy_mail(status, received_at DESC);
