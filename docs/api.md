# API used by the front end

Without Google credentials, `GET /auth/google` answers 404 and the page hides the sign in button. The judge
demo still works.

To try the requests, import [`usance.postman_collection.json`](usance.postman_collection.json) into Postman.

All paths start with `/api`. Bodies are JSON. The session is a secure, httpOnly
cookie. Amounts are strings, such as `"20"` or `"0.1"`. Dates are ISO strings in UTC.

## Errors

Any failure answers with a 4xx or 5xx status and a code. The front end owns the
wording, in `frontend/src/lib/copy.js`.

```json
{ "error": { "code": "low_balance", "balance": "12", "needed": "20" } }
```

| Code | Extra fields | When |
|---|---|---|
| `signed_out` | | No session (status 401) |
| `low_balance` | `balance`, `needed` | Contract error 10, or the check before approving |
| `wallet_empty`, `wallet_no_usdc` | | The user's own wallet isn't ready to pay |
| `friendbot_down` | | Friendbot didn't answer |
| `past` | | A new payment with a time that has gone |
| `over_limit` | `left` | Over the weekly limit |
| `payee_cannot_receive` | | Contract errors 13 and 6 |
| `payee_missing` | | The payee's account doesn't exist |
| `too_early`, `used`, `window_closed` | | Contract errors 102, 101, 103 |
| `payment_changed` | | It is no longer in the state the page showed, or the signed transaction isn't the one we built |
| `no_wallet` | | No wallet connected yet |
| `too_far` | | Due more than 150 days ahead, when the signed permission could end first |
| `wallet_failed` | | What came back isn't a signed transaction |
| `bad_address`, `bad_amount`, `bad_name`, `bad_note` | | A value that can't be saved |
| `event_changed` | | The event changed between showing it and approving it |
| `unknown_result` | | Sent, but the result isn't known yet |
| `duplicate_name` | | That name is already saved |
| `google_down`, `google_reconnect` | | Google didn't answer, or the user must sign in again |
| `demo_low`, `demo_daily_cap`, `rate_limited` | | The demo can't start |
| `demo_amount` | | More than a visitor may pay, or not an amount |
| `demo_later_full` | | Too much of the demo wallet's money is waiting for later payments |
| `demo_too_far` | | More than 30 days ahead |
| `too_late_to_try` | | The early try landed after the payment was due |
| `not_found` | | No such payment |

## Shapes

**Payment**

```json
{
  "id": "p_1",
  "source": "calendar",
  "name": "Bola",
  "address": "G...",
  "amount": "20",
  "asset": "USDC",
  "note": "Logo design",
  "dueAt": "2027-01-01T13:00:00.000Z",
  "expiresAt": "2027-01-01T15:00:00.000Z",
  "status": "planned",
  "changed": false,
  "unsure": false,
  "reason": null,
  "paidAt": null,
  "hash": null
}
```

- `source`: `calendar` or `demo`.
- `note`: what the payment is for, up to 80 characters, or null. It never goes on Stellar.
- `status`: `planned`, `approved`, `sending`, `paid`, `not_paid`, `missed` or `cancelled`.
- `changed`: an approved event was edited, so the old payment must be cancelled.
- `unsure`: true while `sending` and the result is unknown.
- `reason`: set for `not_paid` and `missed`, as `{ "code": "...", ... }`. Codes: `low_balance`
  (with `balance`, `needed`, `asset`), `payee_cannot_receive` (13, 6), `permission` (9),
  `frozen` (11), `used` (101), `window_closed` (103), `not_approved`.
- `hash`: the 64 character hash of the `execute` transaction. The page links to it only after `paid`.

**Me**

```json
{
  "email": "you@example.com",
  "google": "ok",
  "wallet": null,
  "walletApproved": 0,
  "weeklyLimit": "200",
  "people": [{ "id": "1", "name": "Bola", "address": "G...", "planned": 1, "approved": 0 }]
}
```

`planned` and `approved` count the payments to that person that haven't gone out yet. `walletApproved` counts the approved payments still to go out from the connected wallet. `google` is `ok` or `reconnect`. `wallet` and `weeklyLimit` can be null.

## Requests

| Request | Body | Answer |
|---|---|---|
| `GET /health` | | `{ "ok": true }` |
| `GET /config` | | `{ "network": "testnet", "google": true, "demo": { "available": true, "asset": "USDC" } }`. If the demo is off: `{ "available": false, "reason": { "code": "demo_low" } }`. `google` is false when there are no Google credentials |
| `GET /me` | | Me, or 401 |
| `GET /auth/google?zone=Africa/Lagos` | | Redirects to Google, then back to `/calendar`. If it went wrong, `/calendar?problem=` with `google_declined`, `google_permission`, `google_failed`, `google_down` or `google_reconnect` |
| `POST /auth/logout` | | 204 |
| `PUT /me/wallet` | `{ "address" }` | Me |
| `DELETE /me/wallet` | | Me, with `wallet` null. Payments already approved from it still go out, and that wallet can still cancel them |
| `POST /me/wallet/fund` | | 204. Free test XLM from Friendbot, if the wallet has none |
| `POST /me/wallet/usdc/prepare` | | `{ "xdr", "networkPassphrase", "address" }`: the transaction that lets the wallet hold USDC |
| `POST /me/wallet/usdc/submit` | `{ "signedXdr" }` | 204 |
| `PUT /me/limit` | `{ "amount" }` | Me |
| `POST /people` | `{ "name", "address" }` | Me |
| `DELETE /people/:id` | | Me |
| `GET /calendar?from=&to=` | | `{ "payments": [Payment], "rejected": [Rejected], "wallet": "ready", "balance": "85", "promised": "7.5", "limit": { "weekly": "200", "used": "45" } }`. Up to six weeks. `used` is for this week, `promised` is the USDC in approved payments that haven't gone out yet. `balance`, `promised` and `wallet` are null with no wallet. `wallet` is `empty` (no test XLM yet), `no_usdc` (can't hold USDC yet) or `ready` |
| `POST /payments` | `{ "personId", "amount": "20", "note", "dueAt" }`, `note` is optional | 201 and a planned Payment. It writes "Pay Bola 20 USDC" in the Payments calendar in Google, with the note as the event's description. The wallet still has to approve it |
| `DELETE /payments/:id` | | 204. Takes the payment off the calendar and deletes its Google event. An approved one has to be cancelled first, and a paid one stays, so those answer 409 `payment_changed` |
| `POST /payments/:id/approve/prepare` | | `{ "xdr", "networkPassphrase", "address" }`, where `address` is the wallet that must sign |
| `POST /payments/:id/approve/submit` | `{ "signedXdr" }` | Payment |
| `POST /payments/:id/cancel/prepare` | | `{ "xdr", "networkPassphrase", "address" }`, where `address` is the wallet that must sign |
| `POST /payments/:id/cancel/submit` | `{ "signedXdr" }` | Payment |
| `POST /demo` | `{ "name", "amount", "note", "dueAt" }`, all optional. Without `dueAt` it is due 20 seconds after the approval. With it, up to 30 days ahead, amount up to 0.5 | Demo payment |
| `GET /demo/calendar?from&to&id` | | `{ "payment", "payments", "balance", "promised" }`. `id` adds the visitor's own payment |
| `GET /demo/:id` | | Demo payment |
| `POST /demo/:id/approve` | | Demo payment, due 20 seconds from now or at its `dueAt` |
| `POST /demo/:id/cancel` | | Demo payment, `cancelled`, with `cancelHash`. Only while it's approved |
| `POST /demo/:id/early` | | Demo payment, with `tries.early`, the hash of the refused try |
| `POST /demo/:id/again` | | Demo payment, with `tries.again`. Only once it's paid or cancelled |

A demo payment is a payment with five more fields: `tries` (`{ "early", "again" }`, hashes or null), `example` (true for
the ones we made), `approvalHash`, `cancelHash` and `quick` (true if it will be due 20 seconds after the approval). Examples can't be approved, cancelled or tried.

`GET /calendar` also reads the calendar when the last read is a minute old. Both approve requests check the event first.

**Rejected** is a calendar event that can't be paid:
`{ "id", "title", "startsAt", "reason": { "code" } }`. Codes: `title`, `unknown_person`
(with `name`), `guests`, `all_day`, `repeats`, `not_yours`, `past`.
