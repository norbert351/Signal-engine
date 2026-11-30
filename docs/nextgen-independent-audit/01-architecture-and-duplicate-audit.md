# 01. Architecture, Duplicate Calculation & Interface Consistency Audit

**Scope:** Commits `d5cfd64` through `f337e6e` vs existing `@signal-engine/core`, `apps/api`, and `scripts/`  
**Verdict:** PASS WITH REMEDIATION REQUIRED (no duplicated regime/MTF/scoring engines, but TS/Python degradation logic diverges and `nextgen-market-intelligence.ts` passes un-truncated candles to `assessMarketDataIntegrity`).

## 1. Duplicate Calculation Matrix

| Responsibility | Existing Implementation | New Implementation | Duplicate? | Authoritative Owner | Required Action |
|---|---|---|---|---|---|
| Regime detection | `regime-intelligence.ts` (`classifyMarketRegimes`), `regime-engine-v2.ts` | `nextgen-market-intelligence.ts` (calls `classifyMarketRegimes`) | No (extends) | `regime-intelligence.ts` | Retain composition |
| Market trend / Vol / Momentum | `regime-intelligence.ts` (features) | `nextgen-market-intelligence.ts` (maps features + 20-bar `relVol` & ATR percentile) | No (extends) | `regime-intelligence.ts` | Document `relVol` & `volRank` spec |
| Structural analysis (BOS/ChoCH/FVG/Sweep) | `mtf-structure.ts` (`analyzeCausalMarketStructure`), `market-structure.ts` | `nextgen-market-intelligence.ts` (calls `analyzeCausalMarketStructure`) | No (extends) | `mtf-structure.ts` | Retain composition |
| Multi-timeframe agreement | `mtf-structure.ts` (`evaluateMtfAlignment`) | `nextgen-market-intelligence.ts` (calls `evaluateMtfAlignment`) | No (extends) | `mtf-structure.ts` | Retain composition |
| Data integrity | `data-integrity.ts` (`assessMarketDataIntegrity`) | `nextgen-market-intelligence.ts` (calls `assessMarketDataIntegrity`) | No (extends) | `data-integrity.ts` | **Fix:** filter `closedOnly` or separate causal replay vs live-feed integrity |
| Feature diagnostics | None (was backtest-only) | `nextgen-signal-portfolio-intel.ts` (`evaluateSignalFeatureDiagnostics`) | No | `nextgen-signal-portfolio-intel.ts` | Retain + add walk-forward/leakage guardrails |
| Signal scoring | `signal-quality-engine.ts` (`computeSignalQualityScore`) | Consumed by `buildNextGenSignalIntelligence` | No | `signal-quality-engine.ts` | Retain |
| Calibration & drift | `signal-quality-engine.ts` (`evaluateProbabilityCalibration`) | `nextgen-signal-portfolio-intel.ts` (`detectCalibrationDrift` calls `evaluateProbabilityCalibration`) | No (extends) | `signal-quality-engine.ts` | Retain |
| Correlation | `dependence-analysis.ts` (`analyzeTradeDependence`) | `nextgen-signal-portfolio-intel.ts` (`computeRollingReturnCorrelation`) | No (complementary) | `dependence-analysis.ts` (trade clusters) / `nextgen-signal-portfolio-intel.ts` (rolling return series) | Document distinct roles |
| Portfolio exposure & risk | `entry-exit-portfolio-risk.ts` (`evaluatePortfolioRiskAndConcentration`) | `nextgen-signal-portfolio-intel.ts` (`evaluateHypotheticalPortfolioAdvisory` calls `evaluatePortfolioRiskAndConcentration`) | No (extends) | `entry-exit-portfolio-risk.ts` | Retain |
| Entry quality & excursion | `entry-exit-portfolio-risk.ts` (`analyzeEntryExecutionAndExcursion`) | Consumed by `buildLearningOutcomeEvidence` | No | `entry-exit-portfolio-risk.ts` | Retain |
| Strategy compatibility | `qualification-engine.ts` | `nextgen-strategy-intelligence.ts` (`evaluateStrategyRegimeCompatibility`) | No (per-regime breakdown) | `qualification-engine.ts` (overall) / `nextgen-strategy-intelligence.ts` (regime slice) | Retain |
| Strategy degradation | None prior | `nextgen-continuous-validation.ts` (TS) vs `scripts/run_nextgen_continuous_validation.py` (Python) | **YES — DIVERGENT** | Consolidate shared spec | **Remediate:** align TS & Python classification rules, baseline comparison, sample sufficiency (`>= 30`), and `NEVER_QUALIFIED` distinction |
| AI validation | `ai-kb-guard.ts` (`enforceAiReadOnlyGuard`) | `nextgen-continuous-validation.ts` (`buildGroundedResearchExplanation`) | No (wraps) | `ai-kb-guard.ts` | Retain |
| Research scheduling | `scripts/run_nextgen_*.py` | `scripts/run_nextgen_continuous_validation.py` | No | `run_nextgen_continuous_validation.py` | Add atomic temp-file write + stale report check |

## 2. Interface & Data Consistency Findings

1. **TS vs Python Degradation Logic Mismatch:**
   - TS `detectStrategyDegradation` requires `minRequiredSamples = 20` on `rollingReturnsR`, checks `rollingDrawdownPct > 25`, and has no calibration baseline check other than external `CalibrationDriftReport`.
   - Python `classify_strategy_degradation` checks `cappedTrades < 20 or oosTrades < 15`, mixes `overallPf20bps` (full-sample backtest PF) with `oosExp20bps` (OOS expectancy) and `maxDrawdownPct20bps` (full-sample DD), and flags `oosCalibration.brier > baselineBrier + 0.01`.
2. **Causal Integrity Input Mismatch in `nextgen-market-intelligence.ts`:**
   - Line 63 passes raw `input.candles` to `assessMarketDataIntegrity`, whereas line 70 filters `closedOnly` (`<= nowMs`) for regime/structure. Passing future bars in `input.candles` inflates `incompleteBars` and lowers `dataIntegrityScore`, breaking strict prefix invariance on `dataIntegrityScore`.
3. **Timestamps & Precision:**
   - TypeScript uses `nowMs` (epoch ms) and `new Date(nowMs).toISOString()` (UTC ISO-8601); Python uses `datetime.now(timezone.utc).isoformat()`. Rounding is `4` decimals for R-expectancy/PF/win-rate and `2` decimals for percentages/scores in TS, while Python preserves raw JSON precision from upstream research JSONs.
