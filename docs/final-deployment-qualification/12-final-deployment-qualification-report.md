# 12 — Final Deployment Qualification Report

**Branch:** `ops/final-deployment-qualification` (from `0bbc9fc`)  
**Code Commit:** `91bda56`  
**Date:** 2026-11-21

---

## 1. Resource Policy & EXP-08 Patch
- **Baseline**: `7.8 GiB` RAM (`3.2 GiB` available), `4.0 GiB` swap (`340 KiB` free), `PSI some avg10=0.00`, `0` OOMs/restarts across all 21 Signal Engine & test containers.
- **Root Cause**: Co-located stacks paged out `4.0 GiB` idle swap; `EXP-08`'s `free_swap >= 128` gate skipped cycles at `21:02Z` and `22:02Z` despite `3.2 GiB` available RAM.
- **Policy & Patch**: Implemented `evaluateResourcePreflight` in [resource-policy.ts](file:///home/deploy/Signal-engine/packages/core/src/resource-policy.ts) (`5/5` unit tests passing, live host check returns `EXECUTE` with `low_free_swap_advisory_mb:0`). Proposed patch saved at [exp08-preflight.patch](file:///home/deploy/Signal-engine/docs/final-deployment-qualification/exp08-preflight.patch) — **INACTIVE** pending separate owner authorization.

## 2. Browser Acceptance
- Cached Chromium (`/home/deploy/.cache/ms-playwright/chromium-1140/chrome-linux/chrome`) cannot launch due to missing `libatk-1.0.so.0` and no passwordless `sudo`. Real headless browser viewport rendering remains unverified on this VPS; 9-view API endpoints, `DashboardGuard` auth (`401`/`200`), and JS syntax (`new Function`) passed.

## 3. Deployment Candidate & Rollback Rehearsal
- **Candidate**: `signal-engine-api:candidate-qual` (`sha256:640cba98caa2485a3832527f4313a4744687491368b04b5f7e5fb1516663a563`, `pnpm-lock.yaml` `ee2482f63b4a6c74adcbd32bb0a8ce5aa404404eefbf92c98c7c5284b9eb9e09`, Node `v22.23.2`, pnpm `10.20.0`).
- **Isolated Runtime (`se-api-candidate-ops` on `127.0.0.1:14402`)**: Verified `health` (`200`), `system/resources` (`200`), `overview` (`200`, `DEEPSEEK_LIVE`), `401` unauth, `TONUSDT` (`400`), DB outage (`503` / `degraded: true`), and clean rollback rehearsal to `signal-engine-api:candidate-ops` (`sha256:c914f158...`). Staging & production containers were not modified.

## 4. External Integrations
- **DeepSeek**: `DEEPSEEK_API_KEY` safely persisted in `.env` (`0600`). Live call succeeded (`providerKey="deepseek"`, `model="deepseek-flash"`, `usedFallback=false`, `validationPassed=true`, `450` in / `758` out tokens, `$0.000955`, `4293ms`, preserved levels exact).
- **Forex/Metals**: `EUR_USD`..`XAU_USD` (`twelve_data`) have `0` staging candles (`UNAVAILABLE`); `4` live Twelve Data tests skipped to preserve credits.

## 5. Experiment & Safety Integrity
- `EXP-08-FORWARD-SHADOW-V1` (`RUNNING`, `b62f70677f206c08`, `2026-11-21 08:09:40.278+00`) and `EXP-09-HTF-A2-BFG-SHADOW-V1` (`RUNNING`, `f97254aabcaeb0b8`, `2026-11-21 21:18:53.815+00`) untouched (`0` forward signals before/after).
- `TONUSDT` `enabled=f, available=f`; `strategy_configs` `0/6` enabled/approved.

## 6. Final Verdict
**READY WITH LIMITATIONS** — Backend, AI live integration, candidate image, rollback rehearsal, resource policy, and `323` automated tests (`125` core + `37` api + `35` worker + `44` market-data + `13` database + `69` python; `4` live Twelve Data skipped) pass. Two explicit external/host limitations remain before unrestricted production deployment review: (1) real-browser Chromium viewport execution from a workstation/tunnel with ATK libs, and (2) owner authorization to apply [exp08-preflight.patch](file:///home/deploy/Signal-engine/docs/final-deployment-qualification/exp08-preflight.patch) / reclaim host swap. **No production deployment was performed.**
