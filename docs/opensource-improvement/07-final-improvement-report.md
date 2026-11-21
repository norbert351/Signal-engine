# 07 — Final Open-Source Improvement Report

**Date:** 2026-11-21  
**Branch:** `feat/targeted-open-source-improvements` (parent commit: `b4dd15e`)

---

## 1. Area-by-Area Classification & Outcomes

| Area | Status | Summary |
| --- | --- | --- |
| Historical Research Catalog (`catalog.py`) | **IMPROVED** | Added Apache-2.0 `pyarrow` Parquet catalog with SHA-256 provenance, predicate filtering, round-trip verification (`304,304` rows exact), and `19.19x`–`28.05x` load speedup. |
| Vectorized Research Pre-Screener (`screener.py`) | **IMPROVED** | Added clean-room NumPy/Pandas causal pre-screener (`authoritative: false`), avoiding `vectorbt` Commons Clause restrictions. |
| Python Validation Dependence Parity (`validation.py`) | **IMPROVED** | Added `compute_dependence_stats()` mirroring TypeScript `dependence-analysis.ts` (`N_eff`, 4h cluster CI95, block bootstrap, Bonferroni $\alpha$). |
| Portfolio Consecutive-Loss Cooldown (`portfolio-accounting.ts`) | **IMPROVED** | Added clean-room Freqtrade `StoplossGuard` pattern (`cooldownAfterConsecutiveLosses`, `cooldownDurationMs`) with regression tests in `risk-outcome-portfolio.spec.ts`. |
| Market Data Providers (`packages/market-data`) | **RETAINED** | Existing Binance USD-M & Twelve Data adapters, normalization, rate-limit backoff, and quality states already complete. |
| Trade Outcome, Walk-Forward, Qualification, Shadow | **RETAINED** | `outcome-v3`, `rolling-walk-forward.ts`, `dependence-analysis.ts`, `qualification-engine.ts`, and `shadow-tracker.ts` already complete and authoritative. |
| Telegram Notifications (`apps/worker`) | **RETAINED** | Outbox deduplication, HTML escaping, secret redaction, and rate-limit backoff already complete. |
| Technical Indicators (`packages/core`, `services/research`) | **RETAINED** | Existing parity-tested indicators retained; TA-Lib C-library dependency rejected. |
| Execution / Wallets / OpenBB / Nautilus Runtime / GPL Code | **REJECTED** | Violates `tradingExecution=false`, license compatibility (GPL-3.0 / Commons Clause), or duplicate-prevention rules. |
| New DB Tables / API Routes / Scheduled Jobs | **NOT_REQUIRED** | Existing schema (`0001..0019`) and read-only APIs already cover all needs. |

## 2. Production Safety & Remaining Gaps
- `tradingExecution=false`, `0/6` strategies enabled/approved, `37` `shadow_signal_evaluations` preserved, `0` Twelve Data credits consumed, original datasets unmodified.
- **Remaining Gap:** Host free swap (`110.7 MB`) is below `job_runner.py`'s default `128.0 MB` preflight threshold (`ResourceLimits.min_free_swap_mb`), causing 3 `test_job_runner.py` tests to fail under current host swap pressure.
- **Next Recommendation:** Proceed with focused alpha discovery & authoritative `outcome-v3` validation using the accelerated Parquet catalog and vectorized pre-screener (without lowering any qualification gates).
