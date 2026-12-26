#!/usr/bin/env bash
# Runs on the server as a normal user. scripts/deploy-server.sh sends it there and starts it.
# Everything goes in ~/usance, except one line in this user's crontab that keeps it running.
set -euo pipefail

version=$1 domain=$2 port=$3
here=$(cd "$(dirname "$0")" && pwd)
app=$HOME/usance settings=$HOME/usance/usance.env
stop() { echo "$1" >&2; exit 1; }

# Look first, change nothing
[[ $(id -u) != 0 ]] || stop "Run this as a normal user, not as root."
node=$(command -v node) && command -v npm >/dev/null || stop "Node.js and npm aren't installed on this server."
"$node" -e 'const [a, b] = process.versions.node.split(".").map(Number); process.exit(a > 22 || (a === 22 && b >= 12) ? 0 : 1)' \
  || stop "Usance needs Node.js 22.12 or newer. This server has $("$node" -v)."
command -v flock >/dev/null && command -v crontab >/dev/null || stop "This server needs cron and flock."
running() { [[ -f $app/run.lock ]] && ! flock -n "$app/run.lock" true; }
if ! running && [[ -n $(ss -Hltn "sport = :$port") ]]; then
  stop "Port $port is taken on this server. Choose another with APP_PORT=4100."
fi

# Settings. The person fills them in here, so passwords never travel with the code
install -d -m 700 "$app" "$app/versions"
if [[ ! -f $settings ]]; then
  (umask 077; cat > "$settings" <<'SETTINGS'
# Settings for Usance. backend/.env.example explains each one.
# Use a separate database from the one on your computer.
DATABASE_URL=
GOOGLE_CLIENT_ID=
GOOGLE_CLIENT_SECRET=
DEMO_ASSET=USDC
SETTINGS
  )
fi
if ! grep -qE '^DATABASE_URL=.+' "$settings"; then
  stop "Everything is ready except the settings. Fill them in on the server, then run the same command again:
  $settings"
fi

# The new version, next to the old one
new=$app/versions/$version
install -d "$new"
tar -xzf "$here/usance.tar.gz" -C "$new" --no-same-owner
(cd "$new/backend" && npm ci --omit=dev --ignore-scripts --no-audit --no-fund --silent)

halt() { # and wait until the app has let go of the lock
  running || return 0
  kill "$(cat "$app/run.pid")" 2>/dev/null || true
  flock -w 60 "$app/run.lock" true || stop "The running version didn't stop. Look at $app/usance.log."
}
start() { # the first start gets test money, so give it time
  ln -sfn "$1" "$app/current" # first, so if cron starts the app in between, it's this version too
  halt
  setsid nohup "$app/run.sh" >/dev/null 2>&1 < /dev/null &
  for _ in $(seq 60); do
    sleep 2
    curl -fs -m 2 "http://127.0.0.1:$port/api/health" >/dev/null && return 0
  done
  return 1
}

install -m 700 "$here/run.sh" "$app/run.sh"
printf 'PORT=%s\nPUBLIC_URL=https://%s\nNODE=%s\n' "$port" "$domain" "$node" > "$app/run.env"
old=$(readlink "$app/current" || true)
if ! start "$new"; then
  tail -n 20 "$app/usance.log" >&2 || true
  if [[ -n $old && -d $old ]]; then
    start "$old" && stop "The new version didn't start, so the previous one is running again."
  fi
  halt
  stop "Usance didn't start. The last lines of its log are above."
fi

# Every minute cron starts it if it isn't running, which also covers a restart of the server
lines=$(crontab -l 2>/dev/null || true)
if [[ $lines != *"$app/run.sh"* ]]; then
  { [[ -z $lines ]] || printf '%s\n' "$lines"; echo "* * * * * $app/run.sh >/dev/null 2>&1"; } | crontab -
fi

# Keep the last three versions
find "$app/versions" -mindepth 1 -maxdepth 1 -type d | sort | head -n -3 | while read -r folder; do
  [[ $folder == "$(readlink "$app/current")" ]] || rm -rf -- "$folder"
done

echo "Usance is running on this server at http://127.0.0.1:$port"
curl -fs -m 10 "https://$domain/api/health" >/dev/null && echo "And for everyone at https://$domain" \
  || echo "https://$domain doesn't answer yet. The web server in front must send it to 127.0.0.1:$port."
