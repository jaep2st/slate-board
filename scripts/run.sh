#!/bin/bash
# Update and publish. When a game is within three hours, repeat every 10 minutes (7 just before NBA, NHL and NFL games) until the timer brings the next round.
start=$(date +%s); next=$start; failed=0
publish() {
  cp -r site/. out/ && touch out/.nojekyll
  V=$(git rev-parse --short=12 HEAD); echo "$V" > out/version.txt # new file names each version, so phones never mix old and new
  sed -i "s/app\.js\"/app.js?v=$V\"/; s/app\.css\"/app.css?v=$V\"/" out/index.html
  sed -i "s#'\./live\.js'#'./live.js?v=$V'#; s#'\./core\.js'#'./core.js?v=$V'#; s#'\./edge\.js'#'./edge.js?v=$V'#; s/^const BUILD = 'dev'/const BUILD = '$V'/" out/app.js
  sed -i "s#'\./core\.js'#'./core.js?v=$V'#" out/edge.js
  ( set -e; cd out; rm -rf .git; git init -q -b gh-pages; git config user.name props-board; git config user.email actions@users.noreply.github.com
    git add -A; git commit -qm "Board update"; git push -qf "https://x-access-token:$GH_TOKEN@github.com/$R.git" gh-pages; rm -rf .git )
}
for pass in 1 2 3 4; do
  node scripts/update.mjs || failed=1
  publish || { sleep 10; publish; } || failed=1
  [ -n "$LOOP" ] || [ "$(node -p "JSON.parse(require('fs').readFileSync('out/data/meta.json')).fast" 2>/dev/null)" = true ] || break
  gap=$(node -p "+JSON.parse(require('fs').readFileSync('out/data/meta.json')).gap || 600" 2>/dev/null || echo 600)
  next=$(( next + gap )); [ $(( next - start )) -gt 1300 ] && break
  while [ "$(date +%s)" -lt "$next" ]; do
    sleep 20 # step aside at once for a new version of the site or a manual start
    n=$(gh api "repos/$R/actions/workflows/update.yml/runs?per_page=5" --jq '[.workflow_runs[] | select(.event != "schedule" and (.status == "pending" or .status == "queued"))] | length' 2>/dev/null || echo 0)
    [ "${n:-0}" -gt 0 ] && { echo "Another update is waiting, so stopping here"; exit $failed; }
  done
done
exit $failed
