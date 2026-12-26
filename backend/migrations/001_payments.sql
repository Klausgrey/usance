-- One row per payment, from any source. Amounts are whole units (7 decimal places), never floats.
CREATE TABLE payments (
  id                  uuid PRIMARY KEY,
  source              text NOT NULL CHECK (source IN ('demo', 'calendar', 'sheet')),
  contract_payment_id text NOT NULL UNIQUE,          -- the 32 byte id the contract knows, in hex
  asset               text NOT NULL CHECK (asset IN ('XLM', 'USDC')),
  payer_address       text NOT NULL,
  payee_name          text NOT NULL,
  payee_address       text NOT NULL,
  amount              bigint NOT NULL CHECK (amount > 0),
  due_at              timestamptz NOT NULL,
  expires_at          timestamptz NOT NULL CHECK (expires_at > due_at),
  status              text NOT NULL DEFAULT 'planned'
                      CHECK (status IN ('planned', 'approved', 'sending', 'paid', 'not_paid', 'missed', 'cancelled')),
  changed             boolean NOT NULL DEFAULT false, -- approved, then edited at the source
  unsure              boolean NOT NULL DEFAULT false, -- sent, result not known yet
  reason              jsonb,                          -- why it was not paid

  -- Hashes are saved before a transaction is sent, so a restart can always look it up.
  schedule_hash        text,
  schedule_valid_until timestamptz,
  schedule_sent_at     timestamptz,
  execute_hash         text,
  execute_valid_until  timestamptz,

  retry_at            timestamptz,
  paid_at             timestamptz,
  created_at          timestamptz NOT NULL DEFAULT now(),
  updated_at          timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX payments_due ON payments (due_at) WHERE status = 'approved';
CREATE INDEX payments_open ON payments (status) WHERE status IN ('planned', 'sending');
CREATE INDEX payments_demo_day ON payments (created_at) WHERE source = 'demo';
