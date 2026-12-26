-- In the judge demo a visitor can ask the contract to pay too early, and to pay twice.
-- It refuses both. These are the public transactions that show it.
ALTER TABLE payments
  ADD COLUMN early_hash text,
  ADD COLUMN again_hash text;
