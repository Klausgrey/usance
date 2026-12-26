# Put Usance on a server

For a Linux server (VPS) you can log in to with `ssh`. The app runs as your own user, in your own folder, without
`sudo`, so it can share a server with other projects. A web server in front of it handles https.

## Before you start

- The server has Node.js 22.12 or newer, and you may use `cron`, which runs commands on a schedule.
- A domain name points to the server.
- **Use a separate database from the one on your computer**, such as a second database in the same Neon
  project. Two servers on one database would both try to pay the same payments.

Someone with `sudo` on the server does this once: open ports 80 and 443, and point a web server at the app. With
[Caddy](https://caddyserver.com), which gets the https certificate itself, this is all it needs:

```
usance.example.com {
  reverse_proxy 127.0.0.1:4000
}
```

## Deploy

Commit your work first, because the script sends the last commit. Then, from the project folder:

```bash
scripts/deploy-server.sh you@your-server usance.example.com
```

The first time, it stops and asks you to fill in `~/usance/usance.env` on the server. Do that there, so that
passwords never pass through the script:

```bash
ssh -t you@your-server nano usance/usance.env
```

If your `backend/.env` is already filled in, this copies the database address and Google values from it without
showing them. It changes the database name, so first create an empty database with that name in the same project:

```bash
scripts/send-settings.sh you@your-server usance_live
```

Then run the deploy command again. Use it for every later update too. If the new version doesn't answer, the script
puts the previous one back. To use another port than 4000: `APP_PORT=4100 scripts/deploy-server.sh ...`

## After the first deploy

- **Google:** add `https://usance.example.com/api/auth/google/callback` to the redirect addresses of your OAuth client.
- **Demo money:** the hosted demo pays in test USDC. Find the demo wallet's address with
  `ssh you@your-server grep '"Demo pays"' usance/usance.log`, then send it test USDC from
  [Circle's faucet](https://faucet.circle.com). Until then the demo page says the test wallet is running low.
- **Logs:** `tail -f usance/usance.log` on the server.
- **Stop it:** remove its line with `crontab -e`, then `kill $(cat usance/run.pid)`.

## What it puts on the server

| Where | What |
|---|---|
| `~/usance/versions`, `~/usance/current` | the last three versions, and which one is running |
| `~/usance/usance.env` | your settings. Only your user can read it |
| `~/usance/keys.json` | the test keys made on first start. Keep a copy: losing it signs everyone out of Google |
| `~/usance/run.sh` | keeps the app running, and makes sure there's only one copy |
| one line in your `crontab` | runs `run.sh` every minute. If the app is already running, nothing happens |

The app listens only inside the server, so visitors can reach it only through the web server in front.
