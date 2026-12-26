-- The demo calendar's own payments, so it isn't empty when a visitor arrives. They are real testnet payments.
-- The name says which place in the plan a payment fills, so a restart never makes it twice. Null for everyone else's.
ALTER TABLE payments
  ADD COLUMN showcase text,
  ADD CONSTRAINT payments_showcase CHECK (showcase IS NULL OR source = 'demo');

CREATE UNIQUE INDEX payments_showcase_place ON payments (payer_address, asset, showcase);
