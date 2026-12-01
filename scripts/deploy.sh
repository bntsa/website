#!/usr/bin/env bash
# Deploy bentsa.eu on the server: pull, build, restart under pm2.
#
# Run it from the repo on the server:   ./scripts/deploy.sh
#
# Why the restart matters: `next build` replaces .next/static with new hashed
# files, but a Next process that is already running keeps serving the old
# prerendered HTML from memory. That HTML points at chunks that no longer
# exist, so every CSS/JS/font request 404s and the page renders unstyled.
# Always restart after building, never just build.
#
# Overrides (all optional):
#   APP_NAME=bentsa  PORT=3000  BRANCH=master  REMOTE=origin  ./scripts/deploy.sh

set -euo pipefail

APP_NAME="${APP_NAME:-bentsa}"
PORT="${PORT:-3000}"
BRANCH="${BRANCH:-master}"
REMOTE="${REMOTE:-origin}"

cd "$(dirname "$0")/.."

say() { printf '\n==> %s\n' "$*"; }

command -v pm2 >/dev/null || { echo "pm2 is not installed (npm i -g pm2)" >&2; exit 1; }
[ -f .env ] || { echo ".env is missing; the app needs its secrets before it can build" >&2; exit 1; }

say "Fetching $REMOTE/$BRANCH"
git fetch "$REMOTE" "$BRANCH"

# reset rather than pull: the history on $BRANCH has been rewritten before, and a
# plain pull would stop on a conflict. Local edits on the server are discarded.
before="$(git rev-parse --short HEAD)"
git reset --hard "$REMOTE/$BRANCH"
after="$(git rev-parse --short HEAD)"
echo "$before -> $after"

say "Installing dependencies"
npm ci --no-audit --no-fund

say "Building (runs the UniComp transcript check and search-index rebuild first)"
npm run build

say "Restarting $APP_NAME under pm2"
if pm2 describe "$APP_NAME" >/dev/null 2>&1; then
  pm2 restart "$APP_NAME" --update-env
else
  PORT="$PORT" pm2 start npm --name "$APP_NAME" -- start -- -p "$PORT"
fi
pm2 save >/dev/null

say "Health check on port $PORT"
for i in 1 2 3 4 5 6 7 8 9 10; do
  code="$(curl -s -o /dev/null -w '%{http_code}' "http://127.0.0.1:$PORT/" || true)"
  if [ "$code" = "200" ]; then
    # The page must reference stylesheets that actually exist, or this is the
    # stale-build failure again.
    css="$(curl -s "http://127.0.0.1:$PORT/" | grep -o '/_next/static/[^"]*\.css' | head -1 || true)"
    if [ -n "$css" ] && [ "$(curl -s -o /dev/null -w '%{http_code}' "http://127.0.0.1:$PORT$css")" != "200" ]; then
      echo "Home page references $css but it 404s: stale build still being served." >&2
      exit 1
    fi
    say "Deployed $after: / returned 200 and its stylesheet resolves"
    exit 0
  fi
  sleep 2
done

echo "Health check failed (last status: ${code:-none}). Logs: pm2 logs $APP_NAME" >&2
exit 1
