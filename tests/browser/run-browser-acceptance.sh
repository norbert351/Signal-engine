#!/usr/bin/env bash
set -euo pipefail

# Reproducible browser acceptance runner (works locally or via transient Docker Playwright container).
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
export DASHBOARD_BASE_URL="${DASHBOARD_BASE_URL:-http://127.0.0.1:14402}"
export SCREENSHOT_DIR="${SCREENSHOT_DIR:-/tmp/signal-engine-browser-screenshots}"

if [ -n "${PLAYWRIGHT_DOCKER_IMAGE:-}" ]; then
  exec docker run --rm --network host \
    -v "$ROOT/tests/browser:/work" \
    -v "$SCREENSHOT_DIR:$SCREENSHOT_DIR" \
    -w /work \
    -e DASHBOARD_BASE_URL \
    -e DASHBOARD_ACCESS_TOKEN \
    -e SCREENSHOT_DIR \
    "$PLAYWRIGHT_DOCKER_IMAGE" \
    bash -lc "npm install --no-save --no-audit --no-fund playwright@1.50.0 >/dev/null 2>&1 || true; node dashboard.spec.mjs"
fi

cd "$ROOT/tests/browser"
exec node dashboard.spec.mjs
