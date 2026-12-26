# Usance front end

Vite with plain HTML, CSS and JavaScript.

```bash
npm install
npm run dev          # sample data, no server needed
npm run dev:server   # the real API, expected on http://localhost:3000
npm run build        # the real API, output in dist/
```

`npm run dev` says so at the top of every page, because nothing in it is real: no
Stellar, no Google, no money. A production build never contains the sample data.

## Where things are

- `src/main.js`: routes and page start-up
- `src/views/`: one file per screen, plus the calendar, payment block and payment panel they share
- `src/api/http.js`: every call to the server. `src/api/sample.js` exports the same functions with sample data
- `src/api/wallet.js`: the only file that talks to a wallet
- `src/lib/copy.js`: every error sentence, by error code
- `src/styles/`: colours, fonts and layout. `base.css` holds the shared values

The requests and answers are described in [`docs/api.md`](../docs/api.md).

When Express serves `dist/`, it must send `index.html` for `/calendar` and
`/demo/:id`, because those pages are drawn in the browser.
