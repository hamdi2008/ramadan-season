#!/bin/sh
# Publish an update safely:
#   1. stamp one fresh version on every JS/CSS link (so browsers never mix old and new files)
#   2. check every JS file parses
#   3. commit, push, wait for GitHub Pages, and check the live site serves the new version
# Usage: sh scripts/deploy.sh "What changed"
set -e
cd "$(dirname "$0")/.."
MSG="${1:?Give a short description, for example: sh scripts/deploy.sh \"Fix the fasts card\"}"
SITE="https://hamdi2008.github.io/ramadan-season"

VER=$(python3 scripts/bump-version.py | awk '{print $2}')
for f in js/*.js; do node --check "$f"; done

git add index.html admin.html privacy.html manifest.webmanifest js css scripts supabase *.png icon.svg 2>/dev/null || true
git commit -q -m "$MSG

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
git push -q origin main

echo "Waiting for GitHub Pages…"
sleep 15
until [ "$(gh api repos/hamdi2008/ramadan-season/pages/builds/latest --jq .status)" = built ]; do sleep 5; done
LIVE=$(curl -s "$SITE/?nocache=$(date +%s)" | grep -o 'app.js?v=[0-9]*' | cut -d= -f2)
if [ "$LIVE" = "$VER" ]; then
  for u in "js/app.js?v=$VER" "js/track.js?v=$VER" "admin.html"; do
    code=$(curl -s -o /dev/null -w '%{http_code}' "$SITE/$u"); [ "$code" = 200 ] || { echo "Live check failed: $u $code"; exit 1; }
  done
  echo "Live: version $VER"
else
  echo "Live site still shows version $LIVE (expected $VER). GitHub may need another minute."
fi
