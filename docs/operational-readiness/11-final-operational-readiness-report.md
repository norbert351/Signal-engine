# 11 — Final Operational Readiness Report

**Branch:** `ops/operational-readiness-deployment-preparation` (from `2dcac95`)  
**Code Commit:** `b1fc4cb`  
**Date:** 2026-11-21

---

## A. Resource Recovery
- **Baseline / Post-Check**: RAM `7.8 GiB` (`2.8–3.2 GiB` available), Swap `4.0 GiB` (`952 KiB`–`13 MiB` free), `vmstat` `si=0..3, so=0..6`, PSI `some avg10=0.00`, `0` OOM events, `0` restarts across all 21 Signal Engine & test containers.
- **Root Cause**: Multi-stack host sharing (12 `supabase_*`, 3 `alveron-*`, `next-server` `528.9 MiB` RSS, and dual Signal Engine stacks) accumulated `4.0 GiB` of idle swap over 3 weeks. `EXP-08` (`scripts/run_forward_shadow_cron.sh`) checks `FREE_SWAP_MB >= 128`, causing skips at `21:02Z` and `22:02Z`, even though `3.2 GiB` RAM is available.
- **Remediation**: Added `GET /api/v1/system/resources` (`pressureState`, `/proc/meminfo`, PSI, disk, process RSS/heap) + Dashboard Overview `Host Resources` card (`b1fc4cb`). Host swap and `EXP-08` cron were not altered without owner authorization.

## B. Shadow Scheduling
- **`EXP-08-FORWARD-SHADOW-V1`**: `RUNNING`, hash `b62f70677f206c08`, started `2026-11-21 08:09:40.278+00`, last eval `20:02:11.274+00`; skipped `21:02Z` & `22:02Z` (`SKIP resource_pressure free_swap_mb=109` / `12`).
- **`EXP-09-HTF-A2-BFG-SHADOW-V1`**: `RUNNING`, hash `f97254aabcaeb0b8`, started `2026-11-21 21:18:53.815+00`, last eval `21:19:04.366+00`; cron `2 */4 * * *` checks `AVAIL_MEM_MB >= 512` (satisfied).
- **Isolation**: `0` forward signals before/after; configs, hashes, locks, and crons untouched.

## C. Browser Acceptance
- **Limitation**: Cached Chromium (`/home/deploy/.cache/ms-playwright/chromium-1140/chrome-linux/chrome`) fails with missing `libatk-1.0.so.0` and `deploy` lacks passwordless `sudo` (`NO_PASSWORDLESS_SUDO`). Real headless Chromium viewport tests could not run on this VPS.
- **Mitigation**: Verified JS syntax (`new Function`), `DashboardGuard` `401`/`200` flows, and all 9-view API endpoints against the live isolated Docker candidate (`127.0.0.1:14402`).

## D. Deployment Candidate
- **Source Commit**: `b1fc4cb` (`ops/operational-readiness-deployment-preparation`)
- **Image Tag / Digest**: `signal-engine-api:candidate-ops` (`sha256:c914f158bf9f03ec05500bee1bf6b722076552ae66e5e9918e049426cc42b188`)
- **Lockfile Hash**: `ee2482f63b4a6c74adcbd32bb0a8ce5aa404404eefbf92c98c7c5284b9eb9e09`
- **Isolated Runtime Verification**: All 14 checks passed (`health` `5.4ms`, `system/resources` `7.4ms`, `dashboard` `4.6ms`, unauth `401`, auth routes `200`, `TONUSDT` `400`).
- **Rollback Plan**: Documented in [07-staging-runtime-and-rollback-readiness.md](file:///home/deploy/Signal-engine/docs/operational-readiness/07-staging-runtime-and-rollback-readiness.md). **Production deployment did not occur.**

## E. DeepSeek
- `DEEPSEEK_API_KEY` is unset in `.env` / `.env.staging`; platform operates in `DETERMINISTIC_FALLBACK` (`usedFallback=true`) with unit/integration coverage verified. Live authenticated DeepSeek call not performed.

## F. Forex/Metals
- `EUR_USD`, `GBP_USD`, `USD_JPY`, `EUR_JPY`, `XAU_USD` (`twelve_data`) have `0` candles in `signal_engine_staging`; `liveAnalysis` returns `null` honestly. `4` live Twelve Data tests skipped to preserve credits.

## G. Defect Register
- `DEF-01`–`DEF-07` (from `69d79a9`) + `OPS-01` (`b1fc4cb` `GET /api/v1/system/resources`) all verified and passing.

## H. Final Verdict
**READY WITH LIMITATIONS** — Codebase, candidate image, security guards, resource observability, and test suites pass (`120` core + `37` api + `35` worker + `44` market-data + `13` database + `69` python = `318` passed, `4` live Twelve Data skipped). Remaining external/host blockers before full unrestricted readiness: (1) owner-authorized host swap reclamation / `EXP-08` preflight alignment, (2) real-browser Chromium run from an environment with OS GUI/ATK libs, (3) optional `DEEPSEEK_API_KEY` and staging image cutover when authorized.
