<h1>
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/logo-on-dark.svg">
    <img src="docs/logo.svg" alt="Usance" width="280">
  </picture>
</h1>

Write "Pay Bola 20 USDC" in your own Google Calendar and approve it once with your Stellar wallet.
**The money stays in your wallet until the payment is due.** Then Bola gets it, and the event changes to "Paid" with a
link anyone can open.

**[Try the live demo](https://usance.duckdns.org/demo)**, or see
[a payment the contract refused because it was tried early](https://stellar.expert/explorer/testnet/tx/5b43c424cfbcd05c5c85d7481299daabc2226b35c4cc578d927ee1149671041e).

![The first page of Usance, with an example week where Pay Bola 20 USDC has been paid](docs/usance.png)

The demo makes a real testnet payment in about a minute, and you don't need a Google login or a wallet for it
([steps](#see-a-real-payment)). To pay from your own calendar you need both. You can also
[run Usance on your own computer](#how-to-run).

## Who it's for

Usance is for people who pay others in USDC on agreed dates, like a client paying a freelancer or the lead of a small
team paying several people. Whoever gets paid doesn't need Usance, only a Stellar wallet that can hold USDC.

## How to run

You need [Node.js](https://nodejs.org) 22.12 or newer, git, and an empty Postgres database. This
repository has no Docker setup and no database, so you have to give the app a database address. A free project on
[Neon](https://neon.com) takes about a minute: create it, press Connect, and copy the address that starts with
`postgresql://`. Any other Postgres works too.

```bash
git clone https://github.com/Klausgrey/usance.git
cd usance/backend
cp .env.example .env
```

Open `backend/.env` and paste your database address after `DATABASE_URL=`. Leave everything else as it is. Then:

```bash
npm install
npm run build:pages
npm start
```

The first start takes up to a minute. It creates the tables, makes its own test keys in `backend/data/keys.json`
and gets them free test money. You should see `Usance is ready on http://localhost:3000`.

### See a real payment

1. Open <https://usance.duckdns.org>, or <http://localhost:3000> if you run it yourself, and press
   **Try it with test money**. The calendar is already full of payments from our own test wallet: paid, approved,
   planned and not paid. Press any of them to see its links or what went wrong.
2. In **New payment**, keep what's there or write your own (up to 0.5), and press **Add to calendar**.
3. Press **Approve**. The server signs with its own demo wallet, and the payment is due 20 seconds later. If you chose
   **Pick a time**, it waits on that day as approved and goes out by itself.
4. While you wait, press **Try to pay it early**. The contract refuses, and you get a link to the refused transaction.
5. About 30 seconds after you press Approve (that's what our runs took), the payment turns to Paid and shows its
   public link.
6. Press **Try to pay it twice**. The contract refuses that too.
7. To see one cancelled, press **Write another**, approve it, and press **Cancel this payment** before its time. Then press
   **Try to pay it anyway**. The contract refuses, because cancelling deleted the approval.

![The demo calendar, with a payment that was refused early, paid, and refused a second time](docs/demo.png)

On a first start the calendar fills up over the first minute or two, because each payment is really approved on Stellar.

The hosted site pays in test USDC. A local run pays in test XLM, because you can get that free without a sign up. If you
set `DEMO_ASSET=USDC` it pays in test USDC, but then you have to fill the demo wallet yourself at
[Circle's faucet](https://faucet.circle.com).

### Use your own calendar (optional)

The demo works without Google credentials, but the sign in button stays hidden. To turn it on:

1. In [Google Cloud](https://console.cloud.google.com), turn on the Google Calendar API and make an OAuth client
   of the type "Web application".
2. Add the redirect address `http://localhost:3000/api/auth/google/callback`.
3. While the app is in testing mode, add your own email as a test user.
4. Put the client ID and secret in `backend/.env` and start the server again.

Then sign in, press **New payment**, and follow the buttons. They help you connect a wallet and get test money.

### Settings

All of them go in `backend/.env`. Only `DATABASE_URL` is required.

| Name | What it does | If left empty |
|---|---|---|
| `DATABASE_URL` | Postgres address | The server won't start |
| `PUBLIC_URL` | The address people open. With `https`, cookies are https only | `http://localhost:3000` |
| `PORT`, `HOST` | Where the server listens | `3000`, on every network address |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | Google sign in | Sign in is hidden |
| `TOKEN_KEY` | Encrypts Google's refresh tokens in the database | Made on first start |
| `FEE_SECRET` | Pays network fees. Holds test XLM only and can't move a user's money | Made on first start |
| `DEMO_SECRET`, `DEMO_PAYEE_SECRET` | The demo's own payer and payee | Made on first start |
| `KEYS_FILE` | Where keys made on first start are kept | `backend/data/keys.json` |
| `DEMO_ASSET` | `XLM` or `USDC` for the demo | `XLM` |
| `DEMO_DAILY_CAP`, `DEMO_PER_VISITOR` | Demos allowed in 24 hours, and per visitor in ten minutes | `200`, `5` |
| `TRUST_PROXY` | How many proxies sit in front of the app | `0` |
| `STELLAR_RPC_URL` | The Stellar server to use. The app refuses to start if it isn't testnet | Stellar's public testnet server |

To try the API, import [`docs/usance.postman_collection.json`](docs/usance.postman_collection.json) into Postman.
To put it on a server, see [`docs/deploy.md`](docs/deploy.md).

## Proof on Stellar

One contract, deployed twice on testnet, once for each token:

- test USDC: [`CBAG64AZ…UWWER`](https://stellar.expert/explorer/testnet/contract/CBAG64AZWWAB76J7UVVIEOPVF74NQVMHGT6NXI576CTB5WGGO67UWWER)
- test XLM: [`CCFF2QXV…7T63Y`](https://stellar.expert/explorer/testnet/contract/CCFF2QXVMFGCVBW5QNUH56HQB77D2VCWAJYMX742RVBYX6L4VPN7T63Y)

The same 0.10 USDC payment, start to finish:

| What happened | Result |
|---|---|
| Scheduled with one signature | [Success](https://stellar.expert/explorer/testnet/tx/db3c0944fa7778dd0955ba7103de5dc25187efdf7c6d73d1cb491b60d5aa8675) |
| Someone tries to pay it early | [Refused](https://stellar.expert/explorer/testnet/tx/66ccdc9e2c1d63736d25d4482803c85648aeafccb9129d390654e7cdd9a2c4b9) |
| Paid on time | [Success](https://stellar.expert/explorer/testnet/tx/bba4f9a479226691fcd38c9319e1d74fec7b08bbe4e088c16050599cc8d64d8e) |
| Someone tries to pay it again | [Refused](https://stellar.expert/explorer/testnet/tx/0f82819989fb8acd966659613010a2cf6fdfc45c120500b72f3813d104dca52d) |

Cancelling and the fees are in [`docs/proof.md`](docs/proof.md). To make your own proof, run
`npm run prove:contract` in `backend/`.

## How it works

```mermaid
flowchart LR
  A[Google Calendar<br>Pay Bola 20 USDC] -->|read once a minute| B[Usance server]
  B -->|shows who, how much, when| C[Your wallet]
  C -->|signs once| D[Contract on Stellar]
  B -->|at 2pm: pay it now| D
  D -->|USDC, from your wallet| E[Bola]
  B -->|Paid, with a link| A
```

When you approve, your one signature records the exact payment in the contract and lets the contract take that amount
from your wallet. At the agreed time anyone may tell the contract to pay, and our server does. The money goes straight
from your wallet to theirs, so Usance never holds it.

The contract checks the person, the amount and the two-hour time window, and it pays only once. The weekly limit is
checked by our server. It's there to catch typing mistakes, so don't treat it as a security feature.

### Writing a payment in your calendar

Add an event to the "Payments" calendar that Usance makes for you in Google, or press **New payment** in the app.

- Give it a title like `Pay Bola 20 USDC`. Bola has to be someone you've saved in Usance with their wallet address.
- Pick a start time, up to 150 days ahead. All-day events, repeating events and events with guests aren't paid.
- You can say what it's for in the description, and Usance shows that next to the payment.
- If you change the name, amount or time after approving, our server won't send the old payment, and you approve the new
  one. Cancel the old one too, which removes it from Stellar.

When Usance can't pay an event, the page tells you why.

## What is mocked or unfinished

- Usance runs on testnet only, where money has no value. The server refuses to start on the main network.
- Nobody has audited the contract.
- The demo calendar isn't a Google calendar. Our server makes its payments, from our own demo wallet to a second wallet
  of ours, and the names are made up. The payments, refusals and links are real, on testnet.
- Some demo payments go wrong on purpose. One asks for more than the wallet holds, so our server doesn't send it.
  Others are never approved, so they're missed. Neither has a payment transaction.
- The demo's two "try" buttons send a real transaction, built so the contract can only refuse it.
- The week on the first page is an example with made-up people. The three links under it are real.
- Our server checks the weekly limit. The contract doesn't know about it.
- Deleting a calendar event only stops our server. To cancel for good, press Cancel and sign.
- If your balance is too low when a payment is due, our server doesn't try it again. The payment stays in the contract
  until its two hours end, and if you add money in that time, anyone could still trigger it.
- Usance reads your calendar once a minute while your calendar page is open, and again just before each payment.
- We've made a real payment by hand, from a Google calendar and a browser wallet on testnet. Cancelling has only been
  tested with a throwaway wallet that a script controls.
- `npm run dev` in `frontend/` shows sample data, and says so at the top of every page.

## Where things are

| Folder | What's in it |
|---|---|
| `contract/` | The Soroban contract, in Rust |
| `backend/` | Express, Postgres, Google Calendar and the payment loop ([more](backend/README.md)) |
| `frontend/` | The pages, in plain HTML, CSS and JavaScript ([more](frontend/README.md)) |
| `scripts/` | Deploy and prove the contract, and put the app on a server |
| `docs/` | API, Postman collection, proof and deploying |

## Licence

[MIT](LICENSE).

Built on Stellar. This is independent software, not affiliated with, sponsored or endorsed by the Stellar
Development Foundation.
