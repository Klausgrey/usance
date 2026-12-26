# Put Usance on a server

For a server (VPS) running Ubuntu 22.04 or newer, or Debian 12 or newer, with a domain name that points to it.
The script uses [Caddy](https://caddyserver.com), a web server that gets and renews the https certificate itself.

## Before you start

- You can log in with `ssh`, as root or as a user who may use `sudo`.
- Ports 80 and 443 are open. If nginx or Apache already uses them, the script stops before changing anything.
- **Use a separate database from the one on your computer**, such as a second Neon project. Two servers on one database
  would both try to pay the same payments.

## Deploy

Commit your work first, because the script sends the last commit. Then, from the project folder:

```bash
scripts/deploy-server.sh you@your-server usance.example.com
```

The first time, it stops and asks you to fill in `/etc/usance/usance.env` on the server. Do that there, so that
passwords never pass through the script. Then run the same command again. Use it for every later update too.
If the new version doesn't answer, the script puts the previous one back.

If port 3000 is taken on the server, choose another: `APP_PORT=3100 scripts/deploy-server.sh ...`

## After the first deploy

- **Google:** add `https://usance.example.com/api/auth/google/callback` to the redirect addresses of your OAuth client.
- **Demo money:** the hosted demo pays in test USDC. Find the demo wallet's address with
  `ssh you@your-server sudo journalctl -u usance | grep "Demo pays"`, then send it test USDC from
  [Circle's faucet](https://faucet.circle.com). Until then the demo button says the test wallet is running low.
- **Logs:** `sudo journalctl -u usance -f` on the server.

## What it puts on the server

| Where | What |
|---|---|
| `/opt/usance` | the app, its own copy of Node.js, and the last three versions |
| `/etc/usance/usance.env` | your settings. Only root can read it |
| `/var/lib/usance/keys.json` | the test keys made on first start. Keep a copy: losing it signs everyone out of Google |
| `/etc/caddy/usance.caddy` | the https address |
| `usance` service | starts the app when the server starts, and again if it stops |

The app listens only inside the server. Visitors reach it through Caddy.
