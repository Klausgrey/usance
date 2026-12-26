-- Reading each user's own "Payments" calendar. Events that can't be paid are kept only to show why.
ALTER TABLE users
  ADD COLUMN google_token  text,                       -- the refresh token, encrypted with TOKEN_KEY
  ADD COLUMN calendar_id   text,
  ADD COLUMN rejected      jsonb NOT NULL DEFAULT '[]';

ALTER TABLE payments
  ADD COLUMN event_id        text,                     -- the calendar event it was written in
  ADD COLUMN event_version   integer,                  -- goes up when an approved event is edited
  ADD COLUMN event_marked_at timestamptz,              -- when "Paid" was written into the event
  ADD CONSTRAINT payments_event CHECK ((source = 'calendar') = (event_id IS NOT NULL AND event_version IS NOT NULL));

CREATE UNIQUE INDEX payments_event_version ON payments (user_id, event_id, event_version);
