# Module 2: Strategy Intelligence & Regime Compatibility

**Date:** 2026-11-30  
**Module:** `packages/core/src/nextgen-strategy-intelligence.ts`  
**Artifact:** `research/next_generation_intelligence/strategy_compatibility_report.json`  
**Status:** Implemented & Tested (`tradingExecution: false`, `autoPromotionAllowed: false`)

## 1. Design & Reuse

Module 2 extends the platform's existing statistical qualification (`qualification-engine.ts`) and market condition snapshots (`nextgen-market-intelligence.ts`) without creating a competing scoring or execution engine.

### Key Functions
- `evaluateStrategyRegimeCompatibility({ trades, summaries, minRequiredTrades })`
  - Computes per-regime trade count, expectancy (R), profit factor, max drawdown, win rate, and 95% confidence interval.
  - Enforces a strict sample-sufficiency guard (`minRequiredTrades = 15`): any regime bucket with fewer than 15 trades is classified as `INSUFFICIENT_EVIDENCE` regardless of raw expectancy.
  - Classifies sufficient buckets into `SUPPORTED`, `NEUTRAL`, or `UNSUPPORTED`.
- `assessStrategySelectionIntelligence({ strategyId, configHash, strategyStatus, marketSnapshot, regimeCompatibility, setupValid, qualified })`
  - Combines historical regime compatibility with the current causal `NextGenMarketConditionSnapshot`, setup validity, and formal statistical qualification state.
  - Hard-locks `tradingExecution: false` and `autoPromotionAllowed: false`.
  - Records explicit `blockingReasons` (`STRATEGY_DISABLED_NOT_PROMOTED`, `MARKET_DATA_BLOCKED`, `REGIME_UNSUPPORTED`, `REGIME_INSUFFICIENT_EVIDENCE`, `CAUSAL_CHANGE_POINT_WARNING`).

## 2. Empirical Strategy Compatibility Findings

Generated from frozen backtest artifacts (`research/signal_quality/validation_results.json` and `research/crypto_next_generation/track_b_swing_results.json`):
- **All 8 Signal Quality hypotheses** (including `SQ-SWING-4H-DAILY-PULLBACK-V1` `08d640e0e5f9a97d` and `SQ-INTRA-1H-VOL-EXP-V1` `f2293ebe57856f7b`): `DISABLED` / `INCONCLUSIVE`, `qualified: false`, `tradingExecution: false`.
- **All 6 Track B Swing strategies** (including `NX-SWING-1D-DONCHIAN-TREND-V1` `6c454019d7daddf2`): `DISABLED` in live strategy registry, `tradingExecution: false` (`EXP-10` remains `OWNER_APPROVED`, unstarted).
