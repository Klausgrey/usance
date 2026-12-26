#!/usr/bin/env bash
# Puts the last commit on a server, in your own folder there, without sudo. See docs/deploy.md.
#   scripts/deploy-server.sh you@your-server usance.example.com
set -euo pipefail

target=${1:-} domain=${2:-} port=${APP_PORT:-4000}
if [[ -z $target || $target == -* || ! $domain =~ ^[a-z0-9-]+(\.[a-z0-9-]+)+$ || ! $port =~ ^[0-9]+$ ]]; then
  echo "Use: scripts/deploy-server.sh you@your-server usance.example.com" >&2
  exit 1
fi

cd "$(dirname "$0")/.."
if [[ -n $(git status --porcelain) ]]; then
  echo "There are changes that aren't committed. Commit them first, because the last commit is what gets sent." >&2
  exit 1
fi

version=$(date -u +%Y%m%d%H%M%S)-$(git rev-parse --short HEAD)
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT

echo "Building $version"
mkdir "$work/app"
git archive HEAD | tar -x -C "$work/app"
# Built here, so a small server doesn't need the memory for it.
(cd "$work/app/frontend" && npm ci --silent && npm run build --silent && rm -rf node_modules)
COPYFILE_DISABLE=1 tar --no-xattrs -czf "$work/usance.tar.gz" -C "$work/app" backend frontend/dist deployments.json

echo "Sending it to $target"
folder=$(ssh "$target" mktemp -d)
scp -q "$work/usance.tar.gz" scripts/server/install.sh scripts/server/run.sh "$target:$folder/"
ssh "$target" "bash $folder/install.sh $version $domain $port; code=\$?; rm -rf $folder; exit \$code"
