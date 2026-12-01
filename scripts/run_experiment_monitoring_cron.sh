#!/usr/bin/env bash
set -euo pipefail

ROOT="/home/deploy/Signal-engine"
cd "$ROOT"

AVAIL_MEM_MB=$(free -m | awk '/^Mem:/ {print $7}')
if [ "${AVAIL_MEM_MB:-0}" -lt 256 ]; then
  echo "$(date -u +%FT%TZ) SKIP monitoring resource_pressure avail_mem_mb=${AVAIL_MEM_MB}"
  exit 0
fi

MONITORING_ENV_FILE="${MONITORING_ENV_FILE:-/home/deploy/.config/signal-engine/monitoring.env}"
if [ ! -r "$MONITORING_ENV_FILE" ]; then
  echo "$(date -u +%FT%TZ) ERROR monitoring env file missing or unreadable: $MONITORING_ENV_FILE" >&2
  exit 1
fi

set -a
# shellcheck disable=SC1090
. "$MONITORING_ENV_FILE"
set +a

if [ -z "${MONITORING_DB_USER:-}" ] || [ -z "${MONITORING_DB_PASSWORD:-}" ]; then
  echo "$(date -u +%FT%TZ) ERROR MONITORING_DB_USER or MONITORING_DB_PASSWORD missing in $MONITORING_ENV_FILE" >&2
  exit 1
fi

unset DATABASE_URL

export MONITORING_DB_NAME="${MONITORING_DB_NAME:-signal_engine_staging}"
export MONITORING_DB_HOST
MONITORING_DB_HOST=$(docker inspect -f '{{range .NetworkSettings.Networks}}{{.IPAddress}}{{end}}' signal-engine-staging-postgres)
if [ -z "$MONITORING_DB_HOST" ]; then
  echo "$(date -u +%FT%TZ) ERROR cannot resolve signal-engine-staging-postgres IP" >&2
  exit 1
fi

export MONITORING_DATABASE_URL
MONITORING_DATABASE_URL=$(python3 -c 'import os, urllib.parse; q=urllib.parse.quote; u=q(os.environ["MONITORING_DB_USER"], safe=""); p=q(os.environ["MONITORING_DB_PASSWORD"], safe=""); h=os.environ["MONITORING_DB_HOST"]; d=os.environ["MONITORING_DB_NAME"]; print(f"postgresql://{u}:{p}@{h}:5432/{d}")')

echo "$(date -u +%FT%TZ) START experiment monitoring"
nice -n 10 node scripts/run_experiment_monitoring.mjs
echo "$(date -u +%FT%TZ) END experiment monitoring"
