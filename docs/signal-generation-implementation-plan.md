# Signal Generation Implementation Plan (Stage 0)

**Date:** 2026-11-20  
**Branch:** `feat/complete-signal-generation-engine`

| Phase | Stages Covered | Deliverables & Verification |
|---|---|---|
| **Phase 1** | Stage 1 (Historical Market Data Coverage) | Detached resumable Binance USD-M (`19` crypto) + credit-budgeted Twelve Data (`5` forex/metals) collection; `full-market-historical-coverage-report.md`, `historical-data-ingestion-reliability.md`, `multi-market-data-quality-report.md`. |
| **Phase 2** | Stage 2 & 3 (TA Completeness, Regime & MTF Validation) | Multi-market TA/regime/MTF validation across expanded dataset + HTF failure investigation; `technical-analysis-completeness-report.md`, `regime-validation-across-markets.md`, `multi-timeframe-validation-across-markets.md`. |
| **Phase 3** | Stage 4, 5, 6, 7 (Setup Engine, Deterministic Signal Engine, Risk, Quality/Ranking) | `setup-detector.ts`, costed `assessSignalRisk()`, `quality-v1` scoring/ranking validation; unit tests + 6 deliverables. |
| **Phase 4** | Stage 8 (DeepSeek Signal Explanation & Analytical Quality) | `explainSignalWithDeepSeek()` + labelled evaluation benchmark; `deepseek-signal-explanation-design.md`, `deepseek-analytical-quality-evaluation.md`. |
| **Phase 5** | Stage 9 & 10 (Backtesting, Ablation A–I, Promotion Gates, Shadow Monitoring) | Detached research backtest across expanded dataset, ablation A–I, promotion gate report, shadow outcome tracker; 5 deliverables. |
| **Phase 6** | Stage 11–15 (API, Telegram Readiness, Reliability, Performance, Final Testing) | Enhanced `formatSignalMessage` + read-only endpoints, failure/reliability test suite, latency/resource benchmarks, full `typecheck`/`test`/`build`/`pytest`, `complete-signal-generation-milestone-final-report.md`. |
