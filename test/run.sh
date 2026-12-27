#!/bin/sh
# Two pretend runs: one before games, one the next morning to check freezing and grading.
set -e
cd "$(dirname "$0")/.."; node --test test/unit.test.mjs test/live.test.mjs | tail -8
rm -rf /tmp/pb; export DATA_DIR=/tmp/pb PROPLINE_API_KEY=test PROPLINE_BASE=http://localhost:8099/v1 FAST=1 NTFY_TOPIC=test NTFY_BASE=http://localhost:8099 ESPN_BASE=http://localhost:1
FAKE_NOW=2026-12-26T20:00:00Z node test/mock.mjs & P=$!; sleep 1
FAKE_NOW=2026-12-26T20:00:00Z node scripts/update.mjs; cp /tmp/pb/boards/2026-12-26.json /tmp/pb-before.json; kill $P
FAKE_NOW=2026-12-26T20:00:00Z SHIFT=57600000 node test/mock.mjs & P=$!; sleep 1
FAKE_NOW=2026-12-27T12:00:00Z node scripts/update.mjs
FAKE_NOW=2026-12-27T12:30:00Z node scripts/update.mjs # scoring order arrives a run later
kill $P
