# Usance backend

Express, Postgres and the payment loop, in one Node.js process. Testnet only.

```bash
npm install
cp .env.example .env    # then set DATABASE_URL, for example from a free Neon project
npm run build:pages     # builds the front end that this server serves
npm start               # http://localhost:3000
```

The first start creates the tables, makes the server's own testnet keys in `data/keys.json`,
and funds them with free test XLM from Friendbot.

## Where things are

- `src/payments/store.js`: all payment SQL. Every change names the status it expects
- `src/payments/signed.js`: builds and sends what the payer signs, to approve or cancel
- `src/payments/wallet.js`: a signed in user's calendar, new payments, checks, approving and cancelling
- `src/users/`: sessions, wallet address, weekly limit and saved people
- `src/google/`: sign in, encrypted refresh tokens, and the Google Calendar requests
- `src/calendar/`: reads an event's title, and keeps payments in step with the calendar
- `src/payments/loop.js`: pays what is due and recovers after a restart
- `src/demo/demo.js`: the judge demo
- `src/stellar/`: the network, our contract's calls and its error numbers
- `src/http/app.js`: the routes, described in [`docs/api.md`](../docs/api.md)
- `migrations/`: plain SQL, run in name order on start

## How a payment is never sent twice

1. One SQL update claims a due payment and marks it `sending`. A calendar payment's event is read again, and
   if it was edited or deleted nothing is sent.
2. The transaction's hash is saved before it is sent.
3. It becomes `paid` only when the network says SUCCESS.
4. If the result isn't known, the saved hash is looked up. It is tried again only once that
   transaction has expired and the network says it never happened.
5. Even if all of that failed, the contract pays each id once.
