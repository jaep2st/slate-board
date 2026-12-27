# The Slate

A daily player props board that updates itself with GitHub Actions. Odds, box scores and injuries come from PropLine.

## Setup

1. Get a free key at https://prop-line.com
2. Settings > Secrets and variables > Actions > New repository secret. Name it `PROPLINE_API_KEY`.
3. Settings > General > Danger Zone > Change visibility > Public.
4. Settings > Pages > Deploy from a branch > `gh-pages`, `/ (root)`.
5. Actions > Update board > Run workflow.

## Good to know

- The updater is scheduled twice an hour. GitHub sometimes starts scheduled runs late.
- `Timer` waits 30 minutes and starts the next update. It needs Settings > Environments > `half-hour` > Wait timer set to 30.
- `Backup trigger` starts an update if none has run in 45 minutes.
- Optional daily phone alert: subscribe to a hard-to-guess topic in the ntfy app and save the same name as the secret `NTFY_TOPIC`.
- The Live tab reads ESPN's public scores from the browser. Its math is in `site/live.js`.
- Leagues, books and the edge settings are in `scripts/config.mjs`.
- Saved data lives on the `gh-pages` branch, which is replaced on every run. Don't edit it by hand.
- Run `test/run.sh` to test with made-up teams.
