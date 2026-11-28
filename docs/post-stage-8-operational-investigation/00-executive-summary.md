# 00 — Executive Summary: Post-Stage-8 Operational Investigation

**Date (UTC):** `2026-11-28T05:56Z` (`2026-11-28 06:56 CET`)  
**Repository:** `/home/deploy/Signal-engine`  
**Branch:** `ops/final-deployment-signoff`  
**HEAD Commit:** `a590d7f` (`e77f0cf` and `839db01` in history)  
**Working Tree:** Clean of tracked changes; untracked `docs/forward-validation-and-shadow-qualification/11-comprehensive-operational-verification.md` preserved.  
**Authorization Scope:** Strictly READ-ONLY investigation and reporting. No containers, databases, host settings, credentials, or experiments were modified.

---

## 1. Operational Verdicts

| Domain | Verdict | Summary |
|---|---|---|
| **Staging Application Functionality** | **READY** | Staging API (`:4401`, `v24.22.3`, `tradingExecution: false`) and all 6 worker roles (`backtests`, `ingestion`, `monitor`, `notifications`, `paper`, `scanner`) have been `Up 6 hours` with `0` restarts, `0` OOMs, `0` failed BullMQ jobs, and `10/10` Playwright views passing. |
| **Market-Data Coverage** | **READY WITH LIMITATIONS** | `4/19` crypto symbols (`BTCUSDT`, `ETHUSDT`, `BNBUSDT`, `SOLUSDT`) are live and fresh; `15/19` remain stale at `2026-11-20T07:44:59.999Z` because staging runtime `CRYPTO_SYMBOLS` only lists 4 symbols. `5/5` Forex/metals instruments are registered under `twelve_data` but have `0` candles (`TWELVE_DATA_API_KEY` unset). `TONUSDT` remains disabled and unavailable. |
| **Host Operational Stability** | **READY WITH LIMITATIONS** | Memory PSI is `0.00%` (`~3,012–3,132 MiB` available RAM) and swap I/O is idle (`si=0, so=0`), but CPU PSI is elevated (`some avg10=27.17–62.74%`, `avg60=33.83–50.55%`, `avg300=42.17–46.49%`) on 4 vCPUs due to multi-stack scheduling contention, and free swap is low (`156–157 MiB` of `4,095 MiB`). |
| **Research Experiment Reliability** | **READY WITH LIMITATIONS** | `EXP-08` (`b62f70677f206c08`) and `EXP-09` (`f97254aabcaeb0b8`) are `RUNNING` without leakage, but `EXP-08` suffered 4 false cron skips (`23:02Z`–`02:02Z`) due to the legacy `FREE_SWAP_MB < 128` preflight while `exp08-preflight.patch` remains inactive. `EXP-09` shows 5 correlated 4h SHORT stop-losses on `2026-11-23T13:59:59.999Z` (common altcoin beta). |
| **Extended Soak Readiness** | **READY WITH LIMITATIONS** (1h) / **NOT READY** (6h, 24h) | Safe for a 1-hour controlled soak (`<= 60 req/min`); 6-hour and 24-hour soaks are **NOT READY** until host CPU contention and unrelated service load are reduced. |
| **Production Deployment Readiness** | **NOT READY** | `0/6` core strategies and `0/3` event strategies are enabled/approved, `15/19` staging crypto symbols are unconfigured in `.env` staging runtime, host CPU PSI is elevated, and Checkpoint E remains closed. |
