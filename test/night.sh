#!/bin/sh
# Night before, game day and the morning after, to check the 9pm message and the early-price record.
cd "$(dirname "$0")/.."; export DATA_DIR=/tmp/pbn PROPLINE_API_KEY=test PROPLINE_BASE=http://localhost:8098/v1 FAST=1 NTFY_TOPIC=test NTFY_BASE=http://localhost:8098 ESPN_BASE=http://localhost:1
rm -rf $DATA_DIR
at() { echo "== $1"; ms=$(( ($(date -d "$1" +%s) - $(date -d 2026-12-26T20:00:00Z +%s)) * 1000 )); FAKE_NOW=2026-12-26T20:00:00Z SHIFT=$ms PORT=8098 node test/mock.mjs & P=$!; sleep 1; FAKE_NOW=$1 node scripts/update.mjs; kill $P; sleep 0.3; }
at 2026-12-28T00:30:00Z
at 2026-12-28T02:10:00Z
at 2026-12-28T02:40:00Z
at 2026-12-28T22:30:00Z
at 2026-12-29T02:10:00Z
at 2026-12-29T13:00:00Z
