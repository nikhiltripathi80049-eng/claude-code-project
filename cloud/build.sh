#!/bin/bash
# app/assets/cloud.js बनाता है: cloud/build.sh [config.json] [output]
set -euo pipefail
cd "$(dirname "$0")/.."
[ -d node_modules/firebase ] || npm ci --no-audit --no-fund
npx esbuild cloud/cloud.js --bundle --minify --target=es2019 --log-level=warning \
  --alias:khata-config="$(realpath "${1:-cloud/config.json}")" --outfile="${2:-app/assets/cloud.js}"
