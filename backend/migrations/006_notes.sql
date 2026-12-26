-- What a payment is for, in the payer's own words. It is also in the calendar event, and never goes on Stellar.
ALTER TABLE payments ADD COLUMN note text CHECK (char_length(note) <= 80);

-- Our own example payments that were written before there were notes.
UPDATE payments SET note = given.note
FROM (VALUES
  ('Ada', 4000000, 'Homepage copy'), ('Ada', 2500000, 'Blog post'),
  ('Chidi', 2000000, 'Photo editing'), ('Chidi', 5000000, 'Website hosting'),
  ('Musa', 2000000, 'Ride to the workshop'), ('Ngozi', 4500000, 'Translation, two pages'),
  ('Tunde', 3000000, 'Logo design'), ('Tunde', 3500000, 'Flyer design'),
  ('Tunde', 5000000000, 'New laptop'), ('Tunde', 250000000000, 'New laptop'),
  ('Zainab', 1500000, 'Social media posts')
) AS given (name, amount, note)
WHERE payments.showcase IS NOT NULL AND payments.payee_name = given.name AND payments.amount = given.amount;
