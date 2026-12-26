#!/usr/bin/env bash
# Runs on the server, as root. scripts/deploy-server.sh sends it there and starts it.
set -euo pipefail

version=$1 domain=$2 port=$3
here=$(cd "$(dirname "$0")" && pwd)
app=/opt/usance settings=/etc/usance/usance.env
stop() { echo "$1" >&2; exit 1; }

# Look first, change nothing
command -v apt-get >/dev/null && command -v systemctl >/dev/null || stop "This script needs Ubuntu or Debian."
case $(uname -m) in
  x86_64) cpu=x64 ;;
  aarch64) cpu=arm64 ;;
  *) stop "No Node.js build for this kind of computer: $(uname -m)" ;;
esac
other=$(ss -Hltnp '( sport = :80 or sport = :443 )' | grep -v '"caddy"' || true)
[[ -z $other ]] || stop "Another web server already uses port 80 or 443, so nothing was changed:
$other"
if ! systemctl is-active --quiet usance && [[ -n $(ss -Hltn "sport = :$port") ]]; then
  stop "Port $port is taken on this server. Choose another with APP_PORT=3100."
fi

# Settings. The person fills them in here, so passwords never travel with the code
if [[ ! -f $settings ]]; then
  install -d -m 700 /etc/usance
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
  stop "Now fill in the settings on the server, then run the same command again:
  sudo nano $settings"
fi

id usance >/dev/null 2>&1 || useradd --system --home-dir /var/lib/usance --shell /usr/sbin/nologin usance
install -d "$app" "$app/versions"

need=()
for tool in curl caddy; do command -v "$tool" >/dev/null || need+=("$tool"); done
if ((${#need[@]})); then
  apt-get update -qq
  DEBIAN_FRONTEND=noninteractive apt-get install -y -qq "${need[@]}"
fi

# Our own copy of Node.js, checked against the published checksum. The server's own one isn't touched
if [[ ! -x $app/node/bin/node ]]; then
  site=https://nodejs.org/dist/latest-v22.x
  curl -fsS "$site/SHASUMS256.txt" -o "$here/sums"
  file=$(grep -oE "node-v[0-9.]+-linux-$cpu\.tar\.gz" "$here/sums" | head -n 1)
  curl -fsS "$site/$file" -o "$here/$file"
  (cd "$here" && grep " $file\$" sums | sha256sum -c --quiet)
  install -d "$app/node"
  tar -xzf "$here/$file" -C "$app/node" --strip-components=1
fi

# The new version, next to the old one
new=$app/versions/$version
install -d "$new"
tar -xzf "$here/usance.tar.gz" -C "$new" --no-same-owner
(cd "$new/backend" && PATH="$app/node/bin:$PATH" npm ci --omit=dev --ignore-scripts --no-audit --no-fund --silent)

cat > /etc/systemd/system/usance.service <<UNIT
[Unit]
Description=Usance
After=network-online.target
Wants=network-online.target

[Service]
User=usance
WorkingDirectory=$app/current/backend
ExecStart=$app/node/bin/node src/index.js
Environment=NODE_ENV=production PORT=$port HOST=127.0.0.1 TRUST_PROXY=1
Environment=PUBLIC_URL=https://$domain KEYS_FILE=/var/lib/usance/keys.json
EnvironmentFile=$settings
StateDirectory=usance
StateDirectoryMode=0700
Restart=always
RestartSec=5
NoNewPrivileges=yes
PrivateTmp=yes
ProtectHome=yes
ProtectSystem=strict

[Install]
WantedBy=multi-user.target
UNIT
systemctl daemon-reload
systemctl enable --quiet usance

start() { # the first start gets test money, so give it time
  ln -sfn "$1" "$app/current"
  systemctl restart usance
  for _ in $(seq 60); do
    sleep 2
    curl -fs -m 2 "http://127.0.0.1:$port/api/health" >/dev/null && return 0
  done
  return 1
}
old=$(readlink "$app/current" || true)
if ! start "$new"; then
  journalctl -u usance -n 20 --no-pager >&2
  if [[ -n $old && -d $old ]]; then
    start "$old" && stop "The new version didn't start, so the previous one is running again."
  fi
  stop "Usance didn't start. The last lines of its log are above."
fi

# https
cat > /etc/caddy/usance.caddy <<CADDY
$domain {
	encode gzip
	reverse_proxy 127.0.0.1:$port
}
CADDY
grep -qxF 'import usance.caddy' /etc/caddy/Caddyfile || printf '\nimport usance.caddy\n' >> /etc/caddy/Caddyfile
caddy validate --config /etc/caddy/Caddyfile --adapter caddyfile >/dev/null 2>&1 || stop "Caddy doesn't accept /etc/caddy/Caddyfile. The app runs, but not over https yet."
systemctl enable --quiet --now caddy
systemctl reload caddy

# Keep the last three versions
find "$app/versions" -mindepth 1 -maxdepth 1 -type d | sort | head -n -3 | while read -r folder; do
  [[ $folder == "$(readlink "$app/current")" ]] || rm -rf -- "$folder"
done

for _ in $(seq 15); do
  if curl -fs -m 5 "https://$domain/api/health" >/dev/null; then echo "Usance is running at https://$domain"; exit 0; fi
  sleep 2
done
stop "The app runs, but https://$domain doesn't answer yet. Check that the domain points to this server and that ports 80 and 443 are open."
