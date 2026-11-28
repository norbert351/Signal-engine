# Signal Engine — Final Stage 8 Readiness Report

**Date (UTC):** `2026-11-28T00:54Z`  
**Branch:** `ops/final-deployment-signoff`  
**Final Readiness Verdict:** **READY WITH LIMITATIONS**

> **Notice:** Checkpoint A (staging rebuild & restart) was authorized and completed successfully, including live 10-view Playwright acceptance and a 1-hour controlled staging soak. Checkpoints B–E remain closed. **No trading strategy has proven profitability (`0/6` enabled/approved).**

---

## 1. Repository & Infrastructure Baseline
- **Branch:** `ops/final-deployment-signoff`; untracked `11-comprehensive-operational-verification.md` preserved.
- **Staging (`:4401`):** Rebuilt & restarted from `e77f0cf` (`nodeVersion: "v24.22.3"`, `tradingExecution: false`), all 10 containers `healthy`, rollback `:pre-stage8` images tagged, DB backup `backups/staging_pre_stage8_20261127T234134Z.sql.gz` (`9.7 MiB`) saved.
- **Production (`:4400`) & `se-pg-test` (`:15532`):** Completely untouched (`prod uptimeSeconds: 1113788`).

## 2. Resource & Forward Experiment Status
- **Host:** `2,745`–`3,038 MiB` available RAM, `10`–`49 MiB` free swap, `max_load1=7.65` during 1h soak.
- **`EXP-08-FORWARD-SHADOW-V1` (`b62f70677f206c08`):** `RUNNING`, 2 Accepted (`PENDING_OUTCOME`), 13 Rejected; cron skipped at `23:02:01Z` (`free_swap_mb=17 < 128`). Patch remains inactive (Checkpoint C).
- **`EXP-09-HTF-A2-BFG-SHADOW-V1` (`f97254aabcaeb0b8`):** `RUNNING`, 11 Accepted (`8 STOP_LOSS_HIT`, `3 PENDING_OUTCOME`), 95 Rejected.

## 3. Acceptance & Verification Summary
- **Staging Health & Market Data:** `provider:binance_usdm: ok`, `live-markets` returning real `latestCloseTime`, `eligibleCount: 4` (4 symbols in `.env.staging`, 15 symbols stale at Nov 20), `TONUSDT` blocked, `0/6` strategies enabled.
- **Live Browser Acceptance (`:4401`):** **10/10 views passed** (including View 10 `Market Scanner`) across **4/4 viewports** (`1440x900`, `1366x768`, `768x1024`, `390x844`) with `0` overflow and `0` console/page/request errors.
- **1-Hour Staging Soak:** `60/60` samples passed, `0` errors, `0` restarts.
- **Full Automated Suite & Backup Drill:** `pnpm build` (5/5), `pnpm typecheck` (8/8), `pnpm test -- --run` (8/8 tasks), `pytest` (71/71), parity (6/6 `PARITY_OK`), `test-backup-restore-drill.sh` (`DRILL_SUCCESS 20|24|6|0|2|1|1`).

## 4. Remaining Owner Decisions & Limitations
1. **Checkpoint B:** Host swap exhaustion (`10–49 MiB` free) and CPU contention (`max_load1=7.65`).
2. **Checkpoint C:** `OWNER_AUTHORIZED=yes bash scripts/activate-exp08-preflight.sh` for `EXP-08`.
3. **Checkpoint D:** `TWELVE_DATA_API_KEY` for live Forex/metals ingestion (`4` skipped tests).
4. **Staging `.env.staging`:** `CRYPTO_SYMBOLS` currently lists 4 symbols (`BTCUSDT,ETHUSDT,BNBUSDT,SOLUSDT`) instead of 19.
5. **Checkpoint E:** Production deployment / `main` merge & strategy activation (`0/6` qualified).
