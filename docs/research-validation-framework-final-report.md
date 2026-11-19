# Research Validation Framework — Final Report

**Date:** 2026-11-19  
**Branch:** `feat/research-validation-framework` (from `c14cd8d`)

---

## 1. Summary of Completed Work

All four workstreams of the Signal Engine Research Validation & Intelligence Framework have been implemented, tested, and verified against real historical data in isolated staging:

1. **Backtesting & Realistic Cost Simulation:** Added dataset integrity validation & SHA-256 versioning (`data_integrity.py`), limit-fill & gap-through-stop handling, same-candle ambiguity tracking, per-trade R/cost attribution, 4 cost scenarios (`optimistic`, `base`, `conservative`, `stress`), regime tagging, and purged+embargoed walk-forward validation (`backtest.py`, `models.py`, `api.py`).
2. **Strategy Hypothesis Validation Engine:** Registered `CTB-SR-PIN-ENGULF`, `WADE-SWEEP-BMS`, and `EMP-DAY-1` in `source_strategies.py` and `hypotheses.py`; built `validation.py` for chronological OOS, parameter sensitivity, cross-symbol, regime, and baseline comparisons; backfilled 24,468+ real Binance USD-M candles (30d `15m`, 90d `1h`, 180d `4h`) into staging.
3. **Multi-Agent Knowledge Evaluation:** Built `AgentEvaluationService` (`agent-evaluation.ts`) with `agent-eval-v1` (14 cases); caught and fixed a false-positive grounding defect in `TradingKnowledgeService` (`notFoundAccuracy` improved from `0.0` to `1.0`); achieved `14/14` pass (`P@5=0.8000`, `MRR=0.9028`, `unsupportedClaimRate=0`).
4. **Central Research Ranking & Promotion Gate:** Implemented `ResearchPromotionGateService` (`promotion-gate.ts`), migration `0013_research_validation_framework.sql`, `research-repository.ts`, `ResearchController` (`/api/v1/research/*`), and extended `/api/v1/dashboard` tabs 8–11.

---

## 2. Promotion Gate Decisions (Real Staging Data, Base Costs)

| Rank | Candidate | Decision | Score | Key Findings |
|---:|---|---|---:|---|
| 1 | `EMP-DAY-1` | `FAILED` | 69.38 | Strong OOS (PF 2.0018) driven by `SOLUSDT`; overall -11.18%, MaxDD 49.73% (>20%), WF 15/32 (<50%). |
| 2 | `CTB-SR-PIN-ENGULF` | `FAILED` | 38.86 | Gross PF 1.1304 (+47.82%) eroded by 828-trade cost drag (1.4584) to Net PF 0.7944 (-65.68%), MaxDD 73.24%, WF 15/48. |
| 3 | `WADE-SWEEP-BMS` | `FAILED` | 38.14 | Positive overall net (+39.96%, PF 1.1703) & `4h` (PF 1.9516), but MaxDD 43.20% (>20%) & WF 20/48 (<50%). |

---

## 3. Known Limitations & Recommended Next Phase

- **Forex & Gold:** 0 candles in staging (Twelve Data not configured for historical backfill).
- **Visual Understanding:** Agents trace visual asset metadata & page provenance (`1.0000`), but direct chart pixel vision is unsupported.
- **Recommended Next Phase:** Isolate `WADE-SWEEP-BMS` on `4h` with portfolio-level volatility/drawdown sizing (targeting MaxDD <= 20%) and run a fresh unseen forward shadow-test period after explicit operator authorization.

---

## 4. Safety Controls Verified

- `tradingExecution=false`; no exchange orders or credentials.
- All 6 v1 `strategy_configs` remain `enabled=false, approved=false` in staging.
- `TONUSDT` remains `enabled=false`.
- Production containers (`signal-engine-*-1`) and `se-pg-test` (`0.0.0.0:15532`) untouched.
