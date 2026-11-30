# 00. Starting State and Data-Capability Audit

**Audit Timestamp:** 2026-11-30T22:57:30+01:00  
**Branch:** `feat/crypto-signal-pipeline`  
**Starting Commit:** `c76b9f6`  
**Status:** READY TO PROCEED (0 new DB migrations required; historical trades can be materialized directly from `market_candles` via `run_nextgen_backtests.py` & `run_signal_quality_research.py`).

## 1. Host & Protected-State Baseline

- **Resources (`free -m`, `df -h /`, PSI):** `7941 MB` total RAM, `3242 MB` available, `455 MB` free swap; `18G` free disk (`82%` used); CPU PSI `avg60=47.15`, Memory PSI `avg60=0.03`.
- **Protected State (`signal_engine_staging` DB):**
  - `EXP-08-FORWARD-SHADOW-V1` (`b62f70677f206c08`): `RUNNING`
  - `EXP-09-HTF-A2-BFG-SHADOW-V1` (`f97254aabcaeb0b8`): `RUNNING`
  - `EXP-10-SWING-1D-DONCHIAN-SHADOW-V1` (`6c454019d7daddf2`): `OWNER_APPROVED`, `started_at = NULL`
  - `TONUSDT`: `enabled = false, available = false`; all strategies `DISABLED`, `tradingExecution = false`.
- **Database Inventory (`signal_engine_staging`):** `market_candles`: `2,919,226` rows; `research_forward_signals`: `202` rows; `backtest_runs`: `1` row; `paper_trade_records`: `0` rows.

## 2. Data Completeness Matrix

| Evidence Field | Existing Source | Coverage | Missing Information | Proposed Action |
|---|---|---|---|---|
| `tradeId` / `signalKey` | `research_forward_signals` (forward), `Trade` dataclass in `run_nextgen_backtests.py` (historical) | Forward: 202 rows; Historical: in-memory only | Not persisted in `validation_results.json` / `track_b_swing_results.json` | Materialize `ResearchTradeEvidence` JSONL/JSON from deterministic backtest replay |
| `strategyId`, `strategyVersion`, `configHash` | `strategy_specs.json`, `strategy_hypotheses.json`, `research_forward_experiments` | 100% of frozen specs | Missing on individual trade export | Attach `strategyId`, `strategyVersion`, `configHash` on export |
| `symbol`, `timeframe`, `direction` | `Trade` dataclass (`run_nextgen_backtests.py`), `research_forward_signals` | 100% | None | Export directly |
| `entryTimestamp`, `exitTimestamp` | `Trade.entry_ms`, `Trade.exit_ms` | 100% for simulated closed trades | Missing in aggregate JSONs | Export UTC ISO-8601 + epoch ms |
| `entryPrice`, `exitPrice`, `initialStopPrice`, `targetPrice` | `Trade.entry_price`, `sl_price`, `tp_price`, `stop_pct` | Entry/SL/TP present; `exitPrice` derivable from `exit_reason` (`TP`/`SL`/`TIME`) | Explicit `exitPrice` field not stored on `Trade` | Compute exact `exitPrice` when determinable or `null` if unknown (`never fabricate`) |
| `grossReturnR`, `netReturnR`, `feesR`, `slippageR`, `fundingR` | `Trade.gross_r` + `net_r_for_cost(trade, cost_bps, funding_bps_per_8h=1.0)` | 100% for 20bps & 30bps models | Split into combined `cost_r` | Expose `grossReturnR`, `netReturnR20bps`, `netReturnR30bps`, `costR20bps`, `fundingR` |
| `mfeR`, `maeR` | `entry-exit-portfolio-risk.ts` (prospective), not on `Trade` | Null in historical `Trade` | Historical bar-by-bar MFE/MAE | Preserve `null` with `missingDataReasons: ["MFE_MAE_NOT_CAPTURED_IN_BACKTEST_SUMMARY"]` |
| `entryRegime`, `exitRegime` | `Trade.btc_regime` | `entryRegime` (`TREND_UP`/`RANGE`/`TREND_DOWN`) | `exitRegime` not captured | Preserve `entryRegime` and `exitRegime: null` |
| `clusterId` | `dependence-analysis.ts` (4h window), `research_forward_signals.cluster_id` | Deterministic 4h window & event clustering | Cross-symbol & regime-event clustering | Implement Module 3 multi-method deterministic clustering |

## 3. Engine Ownership (Zero Duplication)

- **Trade & Portfolio Risk:** Extend `packages/core/src/entry-exit-portfolio-risk.ts` & `nextgen-signal-portfolio-intel.ts`.
- **Dependence & Clustering:** Extend `packages/core/src/dependence-analysis.ts` (`analyzeTradeDependence`).
- **Strategy Compatibility & Continuous Validation:** Extend `nextgen-strategy-intelligence.ts` and `nextgen-continuous-validation.ts`.
- **Dashboard:** Extend `apps/api/src/dashboard.controller.ts` and `apps/api/src/dashboard.ui.ts`.
