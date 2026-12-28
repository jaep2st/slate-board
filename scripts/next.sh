#!/bin/sh
# Start the 30 minute timer for the next update, unless one is already waiting.
going=$(gh api "repos/$R/actions/workflows/timer.yml/runs?per_page=5" --jq '[.workflow_runs[] | select(.status == "waiting" or .status == "queued" or .status == "pending" or .status == "requested")] | length')
if [ "$going" = 0 ]; then gh api -X POST "repos/$R/actions/workflows/timer.yml/dispatches" -f ref=main && echo "Next update set"; else echo "Already set"; fi
