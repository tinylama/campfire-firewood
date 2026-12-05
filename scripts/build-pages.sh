#!/usr/bin/env bash
# Assemble a static site for GitHub Project Pages (no Vite bundle step).
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
OUT="$ROOT/dist"
rm -rf "$OUT"
mkdir -p "$OUT"
cp "$ROOT/index.html" "$OUT/index.html"
cp -a "$ROOT/public/assets" "$ROOT/public/basis" "$OUT/"
cp "$ROOT/public/sw.js" "$OUT/sw.js"
# Absolute /assets/ paths break under /campfire-firewood/; use relative.
sed -i \
  -e 's|href="/assets/|href="./assets/|g' \
  -e 's|src="/assets/|src="./assets/|g' \
  "$OUT/index.html"
touch "$OUT/.nojekyll"
echo "Built Pages site at $OUT"
