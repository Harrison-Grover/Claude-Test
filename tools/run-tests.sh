#!/usr/bin/env bash
# Runs tools/test.html in headless Edge and prints the report.
#   tools/run-tests.sh                 smoke test
#   tools/run-tests.sh playtest        simulated playtest (slow: a minute or more)
#   tools/run-tests.sh "playtest&games=10&cap=300"
set -euo pipefail
cd "$(dirname "$0")/.."
EDGE="${EDGE:-/c/Program Files (x86)/Microsoft/Edge/Application/msedge.exe}"
QUERY="${1:-selftest}"
URL="file:///$(pwd -W 2>/dev/null || pwd)/tools/test.html?${QUERY}"
PROFILE="$(mktemp -d)"
trap 'rm -rf "$PROFILE"' EXIT
"$EDGE" --headless --disable-gpu --no-first-run --user-data-dir="$PROFILE" \
  --virtual-time-budget=5000 --dump-dom "$URL" 2>/dev/null \
  | sed -n '/<pre id="report"/,/<\/pre>/p' | sed -e 's/<[^>]*>//g' -e 's/&amp;/\&/g' -e 's/&lt;/</g' -e 's/&gt;/>/g'
