# 10 — Final Post-Stage-8 Investigation Report

**Date (UTC):** `2026-11-28T05:56Z`  
**Branch / Commit:** `ops/final-deployment-signoff` @ `a590d7f`  
**Untracked File Preserved:** `docs/forward-validation-and-shadow-qualification/11-comprehensive-operational-verification.md`

---

## 1. Integrated Findings

1. **Staging Application & Isolation:** Staging (`:4401`, `nodeVersion: v24.22.3`, `tradingExecution: false`) is healthy after ~6 hours uptime with `0` restarts, `0` OOMs, `0` failed BullMQ jobs, `10/10` Playwright views passing, `AdminGuard` returning `401` on unauthorized mutations, and complete network/volume/Telegram isolation from production (`:4400`, `uptimeSeconds: 1131271`).
2. **Host CPU & Swap:** `memory PSI = 0.00%` and `vmstat` `si=0, so=0` prove the `3,938 MiB` used swap is historical allocation with `~3.0 GiB` available RAM. Elevated `CPU PSI` (`27.17–62.74%`) is caused by 4-vCPU scheduling contention across `dockerd`/`containerd`, Supabase (`Logflare`/`Studio`/`Realtime`), Alveron/`n8n`, and 20 Signal Engine containers' 1-minute BullMQ ticks.
3. **Crypto Market-Data Coverage:** `4/19` symbols are fresh; `15/19` are stale at `2026-11-20T07:44:59.999Z` (with `0` `1m` candles) solely because staging runtime `CRYPTO_SYMBOLS` lists 4 symbols instead of 19.
4. **Experiments & Forex:** `EXP-08` experienced 4 false cron skips due to `FREE_SWAP_MB < 128`; `EXP-09` had 5 correlated 4h SHORT stop-losses on `2026-11-23T13:59:59.999Z` (altcoin beta). `5/5` Forex/metals instruments are registered but uningested (`TWELVE_DATA_API_KEY` unset; staging `FOREX_SYMBOLS` only lists 2).
5. **Tests Referenced / Executed:**
   - Executed: Live Playwright 10-view acceptance on `:4401` (`10/10` views, `4/4` viewports, `0` errors) and `@signal-engine/worker` (`5/5` files, `47/47` tests passed against `se-pg-test`).
   - Prior Stage 8 baseline: `pnpm build` (`5/5`), `pnpm typecheck` (`8/8`), `pytest` (`71/71`), parity (`6/6 PARITY_OK`), backup drill (`DRILL_SUCCESS`).

---

## 2. Final Verdicts

- **Staging Application Functionality:** `READY`
- **Market-Data Coverage:** `READY WITH LIMITATIONS`
- **Host Operational Stability:** `READY WITH LIMITATIONS`
- **Research Experiment Reliability:** `READY WITH LIMITATIONS`
- **Extended Soak Readiness:** `READY WITH LIMITATIONS` (1h) / `NOT READY` (6h, 24h)
- **Production Deployment Readiness:** `NOT READY`
