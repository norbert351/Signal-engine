# 04 — Statistical Qualification Audit

## Defect Found in `evaluateQualificationMaturity` (`packages/core/src/qualification-engine.ts`)
Previously, `evaluateQualificationMaturity` checked `totalTrades >= 100`, `oosTrades >= 30`, `effectiveSampleSize >= 30`, `overallPf >= 1.0`, `oosPf >= 1.15`, `oosNetExpectancy > 0`, `maxDrawdownPct <= 20`, `walkForwardPositiveRatio >= 0.5`, and `crossSymbolConsistent`, **but omitted**:
1. Cluster-adjusted 95% CI lower bound (`clusterCi95Lower > 0`).
2. Multiple-testing significance (`statisticallySignificantAfterMultipleTesting`).
3. Parameter stability (`parameterStable`).

Consequently, `BFG_SL_MIN15__R6` previously returned `failedGates = []` and `QUALIFIED_FOR_REVIEW` despite `clusterCi95` crossing zero (`[-0.0583, +0.2607]` / `[-0.0332, +0.2898]`).

## Resolution Implemented (Stage C)
Updated `packages/core/src/qualification-engine.ts` so that when `clusterCi95Lower <= 0`, `statisticallySignificantAfterMultipleTesting === false`, or `parameterStable === false` are supplied, `evaluateQualificationMaturity` records the failed gates and returns `INCONCLUSIVE` instead of `QUALIFIED_FOR_REVIEW`. Verified via new unit test in `packages/core/src/promotion-gate.spec.ts`.

## Maturity Classification for `BFG_SL_MIN15__R6`
- **Historically Reproduced:** Yes (`PF 1.3271`, `OOS PF 1.8966`, `DD 18.45%`).
- **Historically Robust:** Yes across costs (`10–50 bps`), risk levels, and parameter neighbourhood.
- **Statistically Qualified:** **NO (`INCONCLUSIVE`)** — cluster 95% CI spans zero (`[-0.0583, +0.2607]`) and multiple-testing z-test is `false`.
- **Prospectively Validated / Approved:** **NO** (`0` forward observations; `autoApproveAllowed = false`).
