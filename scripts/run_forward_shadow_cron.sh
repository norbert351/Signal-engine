#!/usr/bin/env bash
set -euo pipefail

ROOT="/home/deploy/Signal-engine"
cd "$ROOT"

# Multi-signal resource preflight (proposed replacement — NOT ACTIVE until owner authorization)
PREFLIGHT_OUT=$(node --input-type=module -e '
import fs from "node:fs";
import os from "node:os";
import { evaluateResourcePreflight } from "./packages/core/dist/index.js";
const meminfo = fs.readFileSync("/proc/meminfo", "utf8");
const kb = (k) => { const m = meminfo.match(new RegExp(`^${k}:\\s+(\\d+)\\s+kB`, "m")); return m ? Math.round(Number(m[1]) / 1024) : null; };
let psi = null;
try { const m = fs.readFileSync("/proc/pressure/memory", "utf8").match(/some avg10=([0-9.]+)/); if (m) psi = Number(m[1]); } catch {}
const st = fs.statfsSync(".");
const res = evaluateResourcePreflight({
  availMemMb: kb("MemAvailable"),
  freeSwapMb: kb("SwapFree"),
  psiSomeAvg10: psi,
  loadPerCpu: Number((os.loadavg()[0] / os.cpus().length).toFixed(2)),
  diskFreeGb: Number(((st.bavail * st.bsize) / 1073741824).toFixed(2)),
  criticalContainersHealthy: true,
  activeHeavyJobs: 0
});
console.log(JSON.stringify(res));
process.exit(res.safeToExecute ? 0 : 10);
') || PREFLIGHT_RC=$?

if [ "${PREFLIGHT_RC:-0}" -ne 0 ]; then
  echo "$(date -u +%FT%TZ) SKIP resource_pressure details=${PREFLIGHT_OUT}"
  exit 0
fi

U=$(docker exec signal-engine-staging-postgres sh -c 'printf %s "$POSTGRES_USER"')
P=$(docker exec signal-engine-staging-postgres sh -c 'printf %s "$POSTGRES_PASSWORD"')
D=$(docker exec signal-engine-staging-postgres sh -c 'printf %s "$POSTGRES_DB"')
IP=$(docker inspect -f '{{range .NetworkSettings.Networks}}{{.IPAddress}}{{end}}' signal-engine-staging-postgres)

export DATABASE_URL
DATABASE_URL=$(python3 -c 'import sys, urllib.parse; q=urllib.parse.quote; print(f"postgresql://{q(sys.argv[1], safe=str())}:{q(sys.argv[2], safe=str())}@{sys.argv[4]}:5432/{sys.argv[3]}")' "$U" "$P" "$D" "$IP")

echo "$(date -u +%FT%TZ) START cycle"
node scripts/run_forward_shadow_cycle.mjs
echo "$(date -u +%FT%TZ) END cycle"
