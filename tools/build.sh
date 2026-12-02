#!/usr/bin/env bash
# Builds fish-escape.html: index.html with style.css and every js/*.js inlined, so the whole game
# is one file that can be downloaded, emailed or opened straight from disk.
# Edit the source files, then re-run this; never edit fish-escape.html by hand.
set -euo pipefail
cd "$(dirname "$0")/.."
OUT=fish-escape.html
awk '
  /<head>/ { print; print "  <!-- Built by tools/build.sh from index.html, style.css and js/*.js. Do not edit by hand. -->"; next }
  /<link rel="stylesheet" href="[^"]+">/ {
    match($0, /href="[^"]+"/); f = substr($0, RSTART + 6, RLENGTH - 7)
    print "  <style>"; while ((getline line < f) > 0) print line; close(f); print "  </style>"; next
  }
  /<script src="[^"]+"><\/script>/ {
    match($0, /src="[^"]+"/); f = substr($0, RSTART + 5, RLENGTH - 6)
    print "  <script>"; while ((getline line < f) > 0) print line; close(f); print "  </script>"; next
  }
  { print }
' index.html | tr -d '\r' > "$OUT"
if grep -q '<script src=\|<link rel="stylesheet"' "$OUT"; then echo "build failed: unresolved file" >&2; exit 1; fi
echo "built $OUT ($(wc -c < "$OUT") bytes)"
