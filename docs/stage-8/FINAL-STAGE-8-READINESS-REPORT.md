# Signal Engine — Final Stage 8 Readiness Report

**Date (UTC):** `2026-11-27T23:39Z`  
**Branch:** `ops/final-deployment-signoff`  
**Commit:** `839db01`  
**Final Readiness Verdict:** **READY WITH LIMITATIONS**

> **Notice:** `READY WITH LIMITATIONS` applies to software engineering, safety controls, and isolated acceptance. **Live staging container refresh (Checkpoint A), host swap relief (Checkpoint B), EXP-08 preflight activation (Checkpoint C), Twelve Data credentials (Checkpoint D), and production deployment (Checkpoint E) require explicit owner authorization.** No strategy has proven profitability (`0/6` enabled/approved).

---

## 1. Repository & Infrastructure Baseline
- **Branch / HEAD:** `ops/final-deployment-signoff` at `839db01`; untracked `11-comprehensive-operational-verification.md` preserved.
- **Prod (`:4400`) & Staging (`:4401`):** Both healthy (`tradingExecution=false`), but running older builds (Nov 11–19) predating `3966ba6` and `839db01`.

## 2. Resource Investigation
- **Host:** 4 cores, `7.8 GiB` RAM (`2.8 GiB` available), `4.0 GiB` swap (**`9 MiB` free**), load `3.01 / 6.37 / 7.62`, disk `79%` (inodes `14%`).
- **Signal Engine Footprint:** ~`932 MiB` total across all 20 prod+staging containers (`0` restarts, `0` OOMs). Swap exhaustion is driven by unrelated host services (`next-server`, `n8n`, `supabase_analytics_api`, etc.); CPU PSI is `some avg10=47.13%`.

## 3. Forward Experiments (`EXP-08` & `EXP-09`)
- **`EXP-08-FORWARD-SHADOW-V1` (`b62f70677f206c08`):** `RUNNING`, 2 Accepted (`PENDING_OUTCOME`), 13 Rejected; cron skipped at `23:02:01Z` (`free_swap_mb=17 < 128`). Patch `exp08-preflight.patch` reviewed, **not activated** (Checkpoint C).
- **`EXP-09-HTF-A2-BFG-SHADOW-V1` (`f97254aabcaeb0b8`):** `RUNNING`, 11 Accepted (`8 STOP_LOSS_HIT`, `3 PENDING_OUTCOME`), 95 Rejected. 6/8 stop-losses resolved on the same `2026-11-23T13:59:59Z` market bounce (correlated altcoin beta); sample too small for conclusions.

## 4. Acceptance Summary (Phases D–K)
- **Staging Container Validation (Phase D):** Authorization report prepared in [03-staging-deployment-and-container-validation.md](file:///home/deploy/Signal-engine/docs/stage-8/03-staging-deployment-and-container-validation.md); halted at Checkpoint A.
- **Market Data & Signal Pipeline (Phase E):** Staging DB has 4/19 crypto symbols fresh, 15/19 stale (Nov 20), `TONUSDT` disabled, 0 Forex candles; deterministic pipeline & parity (`6/6 PARITY_OK`) pass.
- **Outcome Tracking (Phase F):** Paper & shadow trackers verified against gaps, partial exits, LTF TP1+SL, `AMBIGUOUS_INTRABAR` null PnL, and expiry (`paper-tracker.spec.ts`, `shadow-lifecycle.spec.ts`).
- **AI & News (Phase G):** 5-state provider lifecycle, SHA-256 caching, singleflight, secret redaction, 11 public feeds, and hyphenated knowledge retrieval verified.
- **Browser Acceptance (Phase H):** Playwright (`Chromium 133.0.6943.16`) passed 9/9 views and 4/4 viewports (`1440x900`, `1366x768`, `768x1024`, `390x844`) with 0 horizontal overflow and 0 page errors against isolated ephemeral API (`127.0.0.1:14402`).
- **Security & Backup Drill (Phase I):** `RateLimitGuard` `TRUST_PROXY`, CORS, Telegram HTML escaping verified; isolated backup/restore drill passed (`DRILL_SUCCESS backup_ms=2 restore_ms=7 counts=20|24|6|0|2|1|1`).
- **Soak Test (Phase J):** 75-request isolated API+DB soak probe passed (`errors=0`, `125,432 KB` RSS); multi-hour staging soak gated on Checkpoints A & B.
- **Full Test Suite (Phase K):** `pnpm build` (5/5), `pnpm typecheck` (8/8), `pnpm test -- --run` (8/8 tasks: `api` 38/38, `worker` 47/47, `core` 130/130, `market-data` 46/46 + 4 live skipped, `database` 14/14), `pytest` (71/71), parity (6/6 `PARITY_OK`).

## 5. Remaining Owner Authorization Checkpoints
1. **Checkpoint A:** Rebuild & restart `signal-engine-staging-*` containers (`839db01`, 19 crypto symbols) and run live staging Playwright acceptance.
2. **Checkpoint B:** Relieve host swap pressure (`9 MiB` free).
3. **Checkpoint C:** `OWNER_AUTHORIZED=yes bash scripts/activate-exp08-preflight.sh` for `EXP-08`.
4. **Checkpoint D:** Configure `TWELVE_DATA_API_KEY` for live Forex/metals ingestion.
5. **Checkpoint E:** Production deployment / `main` merge (only after live staging soak & strategy qualification).
