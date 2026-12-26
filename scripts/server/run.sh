#!/usr/bin/env bash
# Keeps Usance running on a server. install.sh puts it in ~/usance and cron starts it every minute.
# Only one copy can run, because two would both send payments: the second finds the lock taken and ends.
cd "$(dirname "$0")" || exit 1
exec 9> run.lock
flock -n 9 || exit 0
umask 077
source ./run.env # PORT, PUBLIC_URL and where Node.js is, written by install.sh
export NODE_ENV=production HOST=127.0.0.1 TRUST_PROXY=1 KEYS_FILE=$PWD/keys.json PORT PUBLIC_URL

child=
trap '[[ -n $child ]] && kill "$child" 2>/dev/null; wait; exit 0' TERM INT
echo $$ > run.pid

while true; do
  # The log keeps one older part, so it never fills the disk
  if [[ -f usance.log && $(stat -c %s usance.log) -gt 5000000 ]]; then mv usance.log usance.old.log; fi
  # The app holds the lock too. If only this script dies, no second app can start beside it
  "$NODE" --max-old-space-size=512 --env-file=usance.env current/backend/src/index.js >> usance.log 2>&1 &
  child=$!
  wait "$child"
  echo "$(date -u +%FT%TZ) Usance stopped, starting again in 5 seconds" >> usance.log
  sleep 5 9>&- &
  child=$!
  wait "$child"
done
