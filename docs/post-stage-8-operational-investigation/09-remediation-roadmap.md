# 09 — Prioritized Remediation Roadmap

**Date (UTC):** `2026-11-28T05:56Z`  
**Note:** All actions below are proposed only; none have been applied.

---

## Priority 1: Safe Configuration Corrections
- **Action:** Align staging `.env` `CRYPTO_SYMBOLS` (19 symbols, excluding `TONUSDT`) and `FOREX_SYMBOLS` (5 symbols: `EUR_USD,GBP_USD,USD_JPY,EUR_JPY,XAU_USD`).
- **Why / Benefit:** Eliminates config drift between staging DB (`36` instruments) and runtime workers (`4` crypto, `2` forex).
- **Risk / Resource Impact:** Low risk; increases Binance REST weight ~4.75x and adds initial 8-day backfill load for 15 crypto symbols.
- **Rollback:** Restore prior `.env` values and recreate `worker-ingestion` and `worker-scanner`.
- **Owner Authorization Required:** **Yes**.

## Priority 2: Host Resource Remediation (Checkpoint B)
- **Root Cause:** Multi-stack CPU contention across 4 vCPUs (`dockerd`/`containerd`, `supabase_analytics_api` Logflare, `supabase_studio_api`, `alveron` PM2/`n8n`, plus 20 Signal Engine containers) and `3,938 MiB` historical swap allocation.
- **Smallest Safe Change:** Audit and pause/downscale non-essential unrelated host services (e.g., `supabase_analytics_api` / `supabase_studio_api` if unused) or stagger non-critical polling intervals; optionally cycle swap/idle services during a maintenance window.
- **Benefit / Risk / Rollback:** Reduces `CPU PSI` (`27–63%` -> `<15%`) and restores swap headroom; low risk if non-critical UI/analytics services are paused; rollback by restarting paused containers.
- **Owner Authorization Required:** **Yes (Checkpoint B)**.

## Priority 3: Market-Data Coverage
- **Action:** After Priority 1 config update, recreate `signal-engine-staging-worker-ingestion` and `signal-engine-staging-worker-scanner` sequentially to catch up 15 stale crypto symbols (including `1m` candles).
- **Risk / Rollback:** Transient CPU/DB spike during catch-up; rollback by reverting `CRYPTO_SYMBOLS` to 4 symbols.
- **Owner Authorization Required:** **Yes**.

## Priority 4: Forex/Metals Readiness (Checkpoint D)
- **Action:** Supply `TWELVE_DATA_API_KEY`, set `FOREX_SYMBOLS` to all 5 pairs, and recreate `worker-ingestion` / `worker-scanner`.
- **Benefit / Risk:** Enables live `EUR_USD, GBP_USD, USD_JPY, EUR_JPY, XAU_USD` ingestion within existing `FOREX_DAILY_CREDIT_BUDGET=640` and `429` no-retry guards; rollback by unsetting key.
- **Owner Authorization Required:** **Yes (Checkpoint D)**.

## Priority 5: Experiment Reliability (Checkpoint C)
- **Action:** Run `OWNER_AUTHORIZED=yes bash scripts/activate-exp08-preflight.sh` to replace `FREE_SWAP_MB < 128` with `evaluateResourcePreflight()` (`MemAvailable`, `SwapFree`, `memory PSI`, `loadPerCpu`, `diskFreeGb`), eliminating false skips. Keep `EXP-09` running unmodified to collect a larger sample beyond `n=11` before evaluating altcoin beta correlation controls.
- **Rollback:** `cp -p backups/run_forward_shadow_cron.sh.<ts>.bak scripts/run_forward_shadow_cron.sh`.
- **Owner Authorization Required:** **Yes (Checkpoint C)** for `EXP-08` patch.

## Priority 6: Extended Staging Validation
- **Order:** (1) Host CPU remediation (Priority 2) -> (2) 19-symbol staging catch-up (Priority 3) -> (3) 1h soak -> (4) 6h soak -> (5) 24h soak -> (6) Strategy qualification & Checkpoint E review.
- **Owner Authorization Required:** **Yes** for soak execution and Checkpoint E.
