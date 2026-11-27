# 03 — Signal Generation Engine Audit (Area B)

**Files Audited:**
- `packages/core/src/strategies.ts`, `strategy-registry.ts`, `indicators.ts`, `market-structure.ts`, `market-regime.ts`, `regime-engine-v2.ts`, `multi-timeframe.ts`, `signal-pipeline.ts`, `risk.ts`, `risk-engine.ts`, `event-trading.ts`, `htf-alpha-engine.ts`, `multi-strategy-alpha.ts`, `market-intelligence-snapshot.ts`
- `packages/database/src/system-repository.ts`
- `apps/worker/src/scanner.ts`

---

## 1. What Is Working

1. **Strategy Registry & Determinism:** All 6 core strategies (`ema-trend-pullback`, `range-breakout-retest`, `support-resistance-rejection`, `market-structure-continuation`, `trend-reversal-momentum`, `volatility-expansion-breakout`) and 3 event strategies (`pre-event-positioning`, `post-event-momentum`, `post-event-reversal`) are implemented deterministically in TypeScript.
2. **AI Non-Interference:** `evaluateSignalWithIntelligence` (`market-intelligence-snapshot.ts:204-313`) preserves `entry`, `stopLoss`, and `targets` verbatim (`preservedLevels`). AI never modifies deterministic levels or overrides risk validation.
3. **Shadow Pipeline Integrity:** `runShadowEvaluationCycle` (`scanner.ts:229-609`) uses `evaluateStrategyWithIntegrity`, `EventDeduplicationStore`, and `evaluateReentryPolicy` for canonical event identity and deduplication.

---

## 2. Defects & Gaps Found

| ID | Severity | Location | Finding |
|---|---|---|---|
| SG-01 | **High** | `apps/worker/src/scanner.ts:136` | `processScan` hardcodes `dataQualityState: "HEALTHY"` when calling `assessSignalRisk`, bypassing actual candle completeness and gap checks. |
| SG-02 | **High** | `packages/core/src/risk.ts:77-101` | `assessSignalRisk` applies fixed defaults (`expectedHoldHours=16`, `fundingBpsPer8h=1`, `roundTripBps=20`) to all timeframes/markets. Because `buildCandidate` sets TP1 at `2.0R`, any tight-stop setup (`stopDistancePct < ~1.5%`, common on 1m/5m/15m/Forex) has `costedRewardRisk[0] < 1.7` and is rejected. |
| SG-03 | **High** | `packages/core/src/strategies.ts:360-366,406-408` | `evaluateMarketStructureContinuation` and `evaluateTrendReversalMomentum` check `structureWindow.length - 1 - event.index <= 6`, allowing the same BOS/CHoCH event to re-trigger identical signals on up to 7 consecutive candles. |
| SG-04 | **Medium** | `packages/core/src/strategies.ts:134-161`, `index.ts:51-56` | Mechanical target calculation `entry ± risk * cfg.minRewardRisk` can suffer IEEE-754 floating-point drift (`1.9999999999999998 < 2`), causing spurious `validateSignalLevels` / `validateRisk` rejections. |
| SG-05 | **Medium** | `apps/worker/src/scanner.ts:139,198`, `system-repository.ts:246-260` | `processScan` dedupes only by `triggerCloseTime`, and `openSignalConflicts` only checks opposite direction on the **same** timeframe. Repeated same-direction signals on consecutive bars and cross-timeframe conflicts (`15m` LONG vs `1h` SHORT) are not caught. |
| SG-06 | **Medium** | `apps/worker/src/scanner.ts:67-73,229-234,467` | `scanPlans` scans `1m,5m,15m,1h,4h` (omits `1d`), whereas `SHADOW_PLANS` and `CORE_STRATEGY_REGISTRY` cover `15m,1h,4h,1d` (omits `1m,5m`). `runShadowEvaluationCycle` hardcodes `minimumRewardRisk: 2` instead of reading strategy config. |
| SG-07 | **Medium** | `packages/core/src/strategies.ts:483-484`, `indicators.ts:215-224` | `volatility-expansion-breakout` requires `relativeVolume >= 1.2`, which always fails on Forex/metals when Twelve Data returns `null`/0 volume. |
| SG-08 | **Low** | `packages/core/src/htf-alpha-engine.ts`, `multi-strategy-alpha.ts` | 12 HTF hypotheses and 5 multi-strategy alpha candidates exist for research/shadow experiments (`EXP-08`, `EXP-09`), not wired into `CORE_STRATEGY_REGISTRY` (expected while unapproved). |

---

## 3. Missing Tests

- `apps/worker/src/scanner.ts` (`processScan`, `runShadowEvaluationCycle`) unit/integration tests.
- Floating-point R:R boundary test for `buildCandidate` + `validateSignalLevels`.
- Cross-timeframe conflict detection test for `openSignalConflicts`.
- `assessSignalRisk` timeframe/market-aware cost & holding-period tests.
