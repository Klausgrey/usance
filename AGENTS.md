# Working on Usance

Calendar payments on Stellar testnet. Read [`README.md`](README.md) for what it does.

## Run it

Needs Node.js 22.12 or newer and an empty Postgres database (a free Neon project works). There is no Docker setup.

```bash
cd backend
cp .env.example .env      # then set DATABASE_URL. Nothing else is required
npm install
npm run build:pages       # builds frontend/ into frontend/dist
npm start                 # http://localhost:3000
```

The first start takes up to a minute: it creates the tables, makes test keys and funds them.

Check it: `curl localhost:3000/api/health` answers `{"ok":true}`. Then see a real payment:

```bash
curl -X POST localhost:3000/api/demo                 # note the id
curl -X POST localhost:3000/api/demo/<id>/approve    # status: approved
curl -X POST localhost:3000/api/demo/<id>/early      # optional, right away: the contract refuses, tries.early is the hash
curl localhost:3000/api/demo/<id>                    # after about 30 seconds: paid, with a hash
curl -X POST localhost:3000/api/demo/<id>/again      # refused again, tries.again is the hash
curl -X POST localhost:3000/api/demo/<id>/cancel     # on another one, within 20 seconds of approving: cancelled, with cancelHash
```

Pages only, with sample data and no server: `cd frontend && npm install && npm run dev`.

Contract: needs Rust 1.91 or newer with the `wasm32v1-none` target, and stellar-cli 30.1.0. Build with
`cd contract && stellar contract build`, never `cargo build`. The deployed addresses are in `deployments.json`.

## Rules

- Plain JavaScript with ES modules. No TypeScript. No test files: the API is checked with the Postman collection in `docs/`.
- Testnet only. The server must refuse to start on the main network.
- Never ask for, store or log a user's key. Never commit `.env` or `backend/data/`.
- Amounts are strings or BigInt with 7 decimal places. Never floating point.
- A payment address comes only from a saved person, never from the text of a calendar event.
- Save a transaction's hash before sending it. Write `paid` only after the network says SUCCESS.
- All payment SQL lives in `backend/src/payments/store.js`, and each change names the status it expects.
- New SQL goes in a new file in `backend/migrations/`. Don't edit one that has run.
- Error words live in `frontend/src/lib/copy.js`. The server sends only codes.
- Changing a route means changing `docs/api.md` and the Postman collection too.
- For the look and the words, follow [`frontend/DESIGN.md`](frontend/DESIGN.md).
