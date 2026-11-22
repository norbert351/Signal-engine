#!/usr/bin/env bash
set -euo pipefail

# Controlled activation helper for EXP-08 multi-signal resource preflight patch.
# Requires explicit OWNER_AUTHORIZED=yes to apply.

ROOT="/home/deploy/Signal-engine"
TARGET="$ROOT/scripts/run_forward_shadow_cron.sh"
PATCH="$ROOT/docs/final-deployment-qualification/exp08-preflight.patch"
BACKUP_DIR="$ROOT/backups"

cd "$ROOT"

echo "=== EXP-08 Controlled Activation Check ==="
echo "Target: $TARGET"
echo "Patch:  $PATCH"
echo "Target SHA-256 (before): $(sha256sum "$TARGET" | awk '{print $1}')"

if [ "${OWNER_AUTHORIZED:-no}" != "yes" ]; then
  echo "ABORT: OWNER_AUTHORIZED=yes is required. Patch remains INACTIVE."
  exit 1
fi

if ls /tmp/exp08*.lock >/dev/null 2>&1; then
  echo "ABORT: EXP-08 lock file present; wait for active cycle to finish."
  exit 1
fi

mkdir -p "$BACKUP_DIR"
BACKUP="$BACKUP_DIR/run_forward_shadow_cron.sh.$(date -u +%Y%m%dT%H%M%SZ).bak"
cp -p "$TARGET" "$BACKUP"
echo "Backup saved: $BACKUP"

git apply --check "$PATCH"
git apply "$PATCH"
bash -n "$TARGET"
pnpm --filter @signal-engine/core build
pnpm --filter @signal-engine/core test -- src/resource-policy.spec.ts

echo "Target SHA-256 (after):  $(sha256sum "$TARGET" | awk '{print $1}')"
echo "Activated successfully. Rollback command: cp -p '$BACKUP' '$TARGET'"
