# 05 — Qualification-Engine Verification

Audited and hardened `packages/core/src/qualification-engine.ts` (`evaluateQualificationMaturity`):
- **Missing Statistical Evidence Guard:** If `clusterCi95Lower === undefined` or `statisticallySignificantAfterMultipleTesting === undefined`, `evaluateQualificationMaturity` now records `missingClusterCi95` / `missingMultipleTestingEvidence` in `failedGates` and returns **`INCONCLUSIVE`** (never `QUALIFIED_FOR_REVIEW`).
- **Zero-Crossing / Non-Significant Guard:** If `clusterCi95Lower <= 0` or `statisticallySignificantAfterMultipleTesting === false`, returns **`INCONCLUSIVE`**.
- **Parameter Instability Guard:** If `parameterStable === false`, records `isolatedParameterPeak` and returns **`FAILED`**.
- **Existing Gates Preserved:** `totalTrades >= 100`, `oosTrades >= 30`, `effectiveSampleSize >= 30`, `overallPf >= 1.0`, `oosPf >= 1.15`, `oosNetExpectancy > 0`, `maxDrawdownPct <= 20`, `walkForwardPositiveRatio >= 0.5`, `crossSymbolConsistent`.
