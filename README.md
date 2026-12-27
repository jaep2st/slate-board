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
- Leagues, books and the edge settings are in `scripts/config.mjs`.
- Saved data lives on the `gh-pages` branch, which is replaced on every run. Don't edit it by hand.
- Run `test/run.sh` to test with made-up teams.
