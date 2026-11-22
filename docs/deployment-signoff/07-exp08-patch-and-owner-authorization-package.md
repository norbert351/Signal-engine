# 07 — EXP-08 Patch and Owner Authorization Package

**Status:** **INACTIVE — PENDING EXPLICIT OWNER AUTHORIZATION**  
**Patch:** `docs/final-deployment-qualification/exp08-preflight.patch`  
**Activation Helper:** `scripts/activate-exp08-preflight.sh` (`0b3c06f`)  
**Date:** 2026-11-22

---

## 1. Current State & Integrity

- `scripts/run_forward_shadow_cron.sh` SHA-256: `9ccd9a3c00a14a6de70d082ef53a2e3967605cd1a3e7bcfe087cc2098337d4a5` (unmodified).
- Cron schedule unchanged: `2 * * * * /home/deploy/Signal-engine/scripts/run_forward_shadow_cron.sh >> /tmp/exp08-forward-shadow.log 2>&1`.
- Experiment `EXP-08-FORWARD-SHADOW-V1` (`RUNNING`, hash `b62f70677f206c08`, started `2026-11-21 08:09:40.278+00`) untouched.

## 2. Exact Proposed Diff Summary

- Replaces lines 7–12 of `scripts/run_forward_shadow_cron.sh` (`free -m` swap `< 128` gate) with a Node.js ESM call to `evaluateResourcePreflight` from `./packages/core/dist/index.js` reading `/proc/meminfo`, `/proc/pressure/memory`, `os.loadavg()`, and `fs.statfsSync(".")`.
- Logs `SKIP resource_pressure details=${PREFLIGHT_OUT}` and exits `0` when `safeToExecute` is `false` (exit code `10`).
- Does **not** alter the cron schedule, lock path, database connection, `node scripts/run_forward_shadow_cycle.mjs` invocation, configuration hash, or prospective eligibility.

## 3. Reason & Live Evidence

- Co-located host stacks occupy `~4.0 GiB` of idle swap (`freeSwapMb: 0`–`55 MB`), while `availMemMb` is `~3.2 GiB`. The legacy `free_swap >= 128` check blocks `EXP-08` despite healthy available RAM.

## 4. Controlled Activation & Rollback Procedure

1. **Pre-activation check:** Ensure no `/tmp/exp08*.lock` exists and record current SHA-256 (`9ccd9a3c...`).
2. **Owner-authorized activation:**
   ```sh
   OWNER_AUTHORIZED=yes bash scripts/activate-exp08-preflight.sh
   ```
   This backs up `scripts/run_forward_shadow_cron.sh` to `backups/`, verifies `git apply --check`, applies `exp08-preflight.patch`, runs `bash -n`, rebuilds `@signal-engine/core`, and runs `resource-policy.spec.ts`.
3. **Rollback:** Restore the timestamped backup printed by the script:
   ```sh
   cp -p backups/run_forward_shadow_cron.sh.<timestamp>.bak scripts/run_forward_shadow_cron.sh
   ```
