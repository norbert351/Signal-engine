# Phase 8: Research Evidence & Strategy Validation Engine — Final Report

**Date:** 2026-11-19  
**Branch:** `feat/research-evidence-engine` (from `feat/research-validation-framework` @ `64563cf`, foundation `c14cd8d`)

---

## 1. Summary of Completed Work

1. **Historical Data Infrastructure:** Audited all 16 primary staging datasets (`BTCUSDT`, `ETHUSDT`, `BNBUSDT`, `SOLUSDT` × `15m`, `1h`, `4h`, `1d`) using `validate_dataset()` and `classify_bar_regimes()` (`0` missing, `0` duplicates, `0` invalid OHLC/timestamps, `VALID` status, deterministic SHA-256 `datasetVersion` hashes). Documented in [historical-data-coverage-report.md](file:///home/deploy/Signal-engine/docs/historical-data-coverage-report.md).
2. **Backtesting Reliability:** Verified market & limit entry simulation, conservative same-candle stop-first ambiguity tracking (`ambiguous_bars`), gap-through-stop execution, per-trade R/cost attribution, 4 cost scenarios (`optimistic`, `base`, `conservative`, `stress`), chronological splits, and purged+embargoed walk-forward validation. Documented in [backtesting-reliability-report.md](file:///home/deploy/Signal-engine/docs/backtesting-reliability-report.md).
3. **Source-Derived Strategy Research:** Resolved the short-window OOS vs. full-sample paradox for `CTB-SR-PIN-ENGULF` and `WADE-SWEEP-BMS` (plus `EMP-DAY-1`) across `15m`/`1h`/`4h`/`1d`, 4 symbols, market regimes, parameter grids, purged walk-forward, and baselines. Documented in [source-strategy-expanded-ablation-report.md](file:///home/deploy/Signal-engine/docs/source-strategy-expanded-ablation-report.md).
4. **Multi-Agent Knowledge Evaluation:** Verified `AgentEvaluationService` (`agent-eval-v1`, `14/14` passed, `P@5 = 0.8000`, `MRR = 0.9028`, `unsupportedClaimRate = 0`, `notFoundAccuracy = 1.0`, `riskAuthorityPreserved = true`). Documented in [agent-knowledge-evaluation-report.md](file:///home/deploy/Signal-engine/docs/agent-knowledge-evaluation-report.md).
5. **Research Ranking & Promotion Gate:** `ResearchPromotionGateService` (`PASS` / `FAIL` / `INSUFFICIENT_SAMPLE`, `autoActivateAllowed = false`) persisted decisions in `research_promotion_decisions` via migration `0013_research_validation_framework.sql` and exposed `/api/v1/research/*` + `/api/v1/dashboard` views.

---

## 2. Promotion Gate Decisions (Staging Evidence, Base Costs)

| Rank | Candidate | Decision | Composite Score | Primary Blocking Reasons |
|---:|---|---|---:|---|
| 1 | `EMP-DAY-1` | `FAILED` | 69.38 | Max DD `49.73% > 20%`; WF `15/32` (`46.88% < 50%`); `1/4` symbols positive; negative overall return (`-11.18%`) |
| 2 | `CTB-SR-PIN-ENGULF` | `FAILED` | 38.86 | Overall Net PF `0.7944 < 1.0` (`-65.68%`); Max DD `73.24% > 20%`; WF `15/48` (`31.25%`); `0/4` symbols positive |
| 3 | `WADE-SWEEP-BMS` | `FAILED` | 38.14 | Max DD `43.20% > 20%`; WF `20/48` (`41.67% < 50%`), despite `+39.96%` overall net and `4h` PF `1.9516` |

---

## 3. Verification & Safety Controls

- **TypeScript (`pnpm turbo run typecheck && pnpm turbo run build && pnpm turbo run test --concurrency=1`):** `8/8` typecheck, `5/5` build, `8/8` test tasks passed (`@signal-engine/core` 58 tests, `@signal-engine/api` 4 test files, `@signal-engine/market-data` 42 passed / 4 live Twelve Data skipped, `@signal-engine/database` & `@signal-engine/worker` passed).
- **Python (`signal-engine-staging-research:local`):** `48 passed in 4.85s` (`0` failed).
- **Safety Invariants Verified in `signal-engine-staging-postgres`:** `tradingExecution=false`, all 6 v1 `strategy_configs` remain `enabled=false, approved=false`, `TONUSDT` remains `enabled=false`, and `se-pg-test` (`0.0.0.0:15532`) + production containers (`signal-engine-*-1`) are untouched.

---

## 4. Remaining Limitations & Recommended Next Steps

1. **Staging Container Rebuild:** Rebuild the isolated `/home/deploy/Signal-engine-staging` containers when ready to expose the `/api/v1/research/*` routes on port `4401` (code is implemented and tested, but running staging containers predate commit `fb506f2`).
2. **Data Expansion:** Backfill remaining 15 enabled crypto instruments and configure Twelve Data historical backfill if Forex/Gold research is authorized.
3. **Next Research Iteration:** Test `WADE-SWEEP-BMS` isolated to `4h` with portfolio volatility/drawdown sizing targeting `MaxDD <= 20%` before any shadow-stage consideration.
