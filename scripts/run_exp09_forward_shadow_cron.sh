#!/usr/bin/env bash
set -euo pipefail

ROOT="/home/deploy/Signal-engine"
cd "$ROOT"

# Resource preflight: require >= 512 MB available RAM
AVAIL_MEM_MB=$(free -m | awk '/^Mem:/ {print $7}')
if [ "${AVAIL_MEM_MB:-0}" -lt 512 ]; then
  echo "$(date -u +%FT%TZ) SKIP resource_pressure avail_mem_mb=${AVAIL_MEM_MB}"
  exit 0
fi

U=$(docker exec signal-engine-staging-postgres sh -c 'printf %s "$POSTGRES_USER"')
P=$(docker exec signal-engine-staging-postgres sh -c 'printf %s "$POSTGRES_PASSWORD"')
D=$(docker exec signal-engine-staging-postgres sh -c 'printf %s "$POSTGRES_DB"')
IP=$(docker inspect -f '{{range .NetworkSettings.Networks}}{{.IPAddress}}{{end}}' signal-engine-staging-postgres)

export DATABASE_URL
DATABASE_URL=$(python3 -c 'import sys, urllib.parse; q=urllib.parse.quote; print(f"postgresql://{q(sys.argv[1], safe=str())}:{q(sys.argv[2], safe=str())}@{sys.argv[4]}:5432/{sys.argv[3]}")' "$U" "$P" "$D" "$IP")

echo "$(date -u +%FT%TZ) START EXP-09 cycle"
node scripts/run_exp09_forward_shadow_cycle.mjs
echo "$(date -u +%FT%TZ) END EXP-09 cycle"
