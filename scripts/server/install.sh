#!/usr/bin/env bash
# Runs on the server as a normal user. scripts/deploy-server.sh sends it there and starts it.
# Everything goes in ~/usance, except the service file systemd needs in ~/.config/systemd/user.
set -euo pipefail

version=$1 domain=$2 port=$3
here=$(cd "$(dirname "$0")" && pwd)
app=$HOME/usance settings=$HOME/usance/usance.env
export XDG_RUNTIME_DIR=${XDG_RUNTIME_DIR:-/run/user/$(id -u)}
stop() { echo "$1" >&2; exit 1; }

# Look first, change nothing
[[ $(id -u) != 0 ]] || stop "Run this as a normal user, not as root."
node=$(command -v node) && command -v npm >/dev/null || stop "Node.js and npm aren't installed on this server."
"$node" -e 'const [a, b] = process.versions.node.split(".").map(Number); process.exit(a > 22 || (a === 22 && b >= 12) ? 0 : 1)' \
  || stop "Usance needs Node.js 22.12 or newer. This server has $("$node" -v)."
systemctl --user show-environment >/dev/null 2>&1 || stop "This user can't run services of its own (systemctl --user)."
if ! systemctl --user is-active --quiet usance && [[ -n $(ss -Hltn "sport = :$port") ]]; then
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

# The new version, next to the old one
new=$app/versions/$version
install -d "$new"
tar -xzf "$here/usance.tar.gz" -C "$new" --no-same-owner
(cd "$new/backend" && npm ci --omit=dev --ignore-scripts --no-audit --no-fund --silent)

install -d "$HOME/.config/systemd/user"
cat > "$HOME/.config/systemd/user/usance.service" <<UNIT
[Unit]
Description=Usance

[Service]
WorkingDirectory=$app/current/backend
ExecStart=$node src/index.js
Environment=NODE_ENV=production PORT=$port HOST=127.0.0.1 TRUST_PROXY=1
Environment=PUBLIC_URL=https://$domain KEYS_FILE=$app/keys.json
EnvironmentFile=$settings
UMask=0077
Restart=always
RestartSec=5
MemoryMax=1G
NoNewPrivileges=yes

[Install]
WantedBy=default.target
UNIT
systemctl --user daemon-reload

if ! grep -qE '^DATABASE_URL=.+' "$settings"; then
  rm -rf -- "$new"
  stop "Everything is ready except the settings. Fill them in on the server, then run the same command again:
  $settings"
fi
systemctl --user enable --quiet usance

start() { # the first start gets test money, so give it time
  ln -sfn "$1" "$app/current"
  systemctl --user restart usance
  for _ in $(seq 60); do
    sleep 2
    curl -fs -m 2 "http://127.0.0.1:$port/api/health" >/dev/null && return 0
  done
  return 1
}
old=$(readlink "$app/current" || true)
if ! start "$new"; then
  journalctl --user -u usance -n 20 --no-pager >&2 || true
  if [[ -n $old && -d $old ]]; then
    start "$old" && stop "The new version didn't start, so the previous one is running again."
  fi
  systemctl --user stop usance
  stop "Usance didn't start. The last lines of its log are above."
fi

# Keep the last three versions
find "$app/versions" -mindepth 1 -maxdepth 1 -type d | sort | head -n -3 | while read -r folder; do
  [[ $folder == "$(readlink "$app/current")" ]] || rm -rf -- "$folder"
done

echo "Usance is running on this server at http://127.0.0.1:$port"
[[ $(loginctl show-user "$(id -un)" -p Linger --value) == yes ]] \
  || echo "WARNING: it stops when you log out. Someone with sudo must run once: sudo loginctl enable-linger $(id -un)"
curl -fs -m 10 "https://$domain/api/health" >/dev/null && echo "And for everyone at https://$domain" \
  || echo "https://$domain doesn't answer yet. The web server in front must send it to 127.0.0.1:$port."
