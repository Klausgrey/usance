#!/usr/bin/env bash
# Copies the database address and Google values from backend/.env to a server, without showing them.
# The server gets its own database in the same Postgres project, so two servers never pay the same payments.
#   scripts/send-settings.sh you@your-server usance_live
set -euo pipefail

target=${1:-} database=${2:-}
if [[ -z $target || $target == -* || ! $database =~ ^[a-z0-9_]+$ ]]; then
  echo "Use: scripts/send-settings.sh you@your-server name_of_the_database" >&2
  exit 1
fi
cd "$(dirname "$0")/../backend"

node --env-file=.env --input-type=module -e '
  const { DATABASE_URL, GOOGLE_CLIENT_ID = "", GOOGLE_CLIENT_SECRET = "" } = process.env;
  const url = new URL(DATABASE_URL);
  if (url.pathname === `/${process.argv[1]}`) throw new Error("Choose another database than the one in backend/.env.");
  url.pathname = `/${process.argv[1]}`;
  console.log(`DATABASE_URL=${url.href}\nGOOGLE_CLIENT_ID=${GOOGLE_CLIENT_ID}\nGOOGLE_CLIENT_SECRET=${GOOGLE_CLIENT_SECRET}\nDEMO_ASSET=USDC`);
' "$database" | ssh "$target" 'umask 077; mkdir -p usance; cat > usance/usance.env.new && grep -q "^DATABASE_URL=." usance/usance.env.new && mv usance/usance.env.new usance/usance.env'
echo "Done. The settings are on the server, and only your user there can read them."
