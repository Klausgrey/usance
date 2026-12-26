-- People who sign in, who they pay, and what their payments need. No wallet key is ever stored.
CREATE TABLE users (
  id           uuid PRIMARY KEY,
  google_id    text NOT NULL UNIQUE,
  email        text NOT NULL,
  wallet       text,
  weekly_limit bigint CHECK (weekly_limit > 0),       -- whole units, like payment amounts
  time_zone    text NOT NULL DEFAULT 'UTC',           -- decides when a week starts for the limit
  created_at   timestamptz NOT NULL DEFAULT now()
);

-- The cookie holds a random token. Only its hash is kept here.
CREATE TABLE sessions (
  token_hash text PRIMARY KEY,
  user_id    uuid NOT NULL REFERENCES users ON DELETE CASCADE,
  expires_at timestamptz NOT NULL
);

CREATE TABLE people (
  id         uuid PRIMARY KEY,
  user_id    uuid NOT NULL REFERENCES users ON DELETE CASCADE,
  name       text NOT NULL,
  address    text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX people_name ON people (user_id, lower(name));

ALTER TABLE payments
  ADD COLUMN user_id uuid REFERENCES users,           -- null for the judge demo
  ADD COLUMN cancel_hash text,
  ADD COLUMN cancel_valid_until timestamptz,
  ADD COLUMN cancel_sent_at timestamptz,
  ALTER COLUMN payer_address DROP NOT NULL,           -- a payment can be planned before a wallet is connected
  ADD CONSTRAINT payments_payer CHECK (payer_address IS NOT NULL OR status IN ('planned', 'missed')),
  ADD CONSTRAINT payments_owner CHECK ((user_id IS NULL) = (source = 'demo'));

CREATE INDEX payments_user ON payments (user_id, due_at);
