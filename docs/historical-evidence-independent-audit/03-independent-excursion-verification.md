# 03. Audit 2: Independent Excursion Verification (135 Trades & 60-Trade Stratified Sample)

## Independent Verification (`independent_excursion_sample_60.json`, `independent_excursion_all_135.json`)

- **Deterministic stratified sample**: `60` trades selected (`seed=20261201`) across timeframe, direction, and exit reason, alongside full independent verification of all `135` selected trades.
- **Parent-candle consistency**: `0` failures (`parentConsistentFailures: 0` across all `135` trades).
- **Resolving-1m-bar causality check**: `0` one-sided resolving-bar bounded cases (`oneSidedResolvingBarBoundedCount: 0`); all `135/135` trades verified `EXACT` (`meanOrigWidthR: 1.5509R -> meanNewWidthR: 0.0R`, `meanUncertaintyReductionR: 1.5509R`, `medianUncertaintyReductionR: 1.3049R`).
- **Causal hardening defect remediated**:
  - Updated `reconstructExcursionWith1mCandles` in `packages/core/src/historical-archive.ts` so that if the resolving 1m bar's opposite wick exceeds `preLo`/`preHi` (on a TP or SL exit), that side is classified `BOUNDED` rather than `EXACT` (tested in `historical-data-preservation.spec.ts` and `tests/test_excursion_and_budget_audit.py`).
