# 02 — Frozen Configuration Manifests

## Configuration A: Original HTF-A2 Baseline (`HTF-A2-TREND-PULLBACK-SHORT`)
- **Strategy ID:** `HTF-A2-TREND-PULLBACK-SHORT` (`version: 1.0.0`, `htf-alpha-engine.ts`)
- **Dataset SHA-256:** `b1aaea032388c82baafb9759247f5e42e878f4be77cbdcbd0b6f1127931459c6`
- **Timeframes:** `4h` entry, `1d` context, `1h` outcome simulation (`maxHoldHours = 120`, `rrTarget = 2.0`)
- **Cost Model:** `cost-v2-20bps` (`outcome-v3`)
- **Risk Config (`R0`):** `baseRiskPerTradePct = 1.0%`, `maxConcurrentPositions = 5`, `onePerSymbol = true`, `cooldownAfterConsecutiveLosses = 2`, `cooldownDurationMs = 24h`, `maxPerCluster = 2`, `clusterRiskBudgetR = 1.5`, `volatilitySizing = { enabled: true, baselineAtrPct: 2.0, minScale: 0.35, maxScale: 1.0 }`
- **Partitions:** `IN_SAMPLE` (`2025-11-20T23:00Z` to `2026-05-22T10:30Z`), `VALIDATION` (`to 2026-08-21T16:15Z`), `UNTOUCHED_OOS` (`to 2026-11-20T22:00Z`)

## Configuration B: Improved HTF-A2 (`BFG_SL_MIN15__R6`)
- **Strategy ID:** `HTF-A2-TREND-PULLBACK-SHORT` (`htf-alpha-engine.ts` with `intelligenceOptions`)
- **Intelligence Layers:** `enableStructureFilter = true` (`B`), `enableMtfFilter = true` (`F`), `enableCrossMarketFilter = true` (`G`), `minStopDistancePct = 1.5` (`EMPEROR-SL-INVALIDATION-01`)
- **Risk Config (`R6`):** `R0` + `cooldownAfterConsecutiveLosses = 1`, `cooldownDurationMs = 48h`, `correlationExposure = { enabled: true, minCorrThreshold: 0.7 }`
- **Provenance:** Reproducible via `scripts/run_htf_a2_independent_validation.mjs` -> `artifacts/htf-a2-independent-validation/independent_validation_results.json`.
