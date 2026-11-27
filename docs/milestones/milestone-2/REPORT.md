# Milestone 2 Report — Signal Engine and Multi-Timeframe Intelligence

**Date (UTC):** `2026-11-27T23:16Z`  
**Status:** **Completed**  
**Acceptance Verdict:** **PASSED**

---

## 1. Starting State
- `processScan` hardcoded `dataQualityState: "HEALTHY"` and omitted `1d` in `scanPlans`.
- `assessSignalRisk` applied fixed `16h` holding / `5 bps` fee / `1 bps` funding defaults to all timeframes and markets, rejecting tight-stop setups on `15m`/Forex.
- `validateSignalLevels` and `validateRisk` lacked floating-point epsilon tolerance (`1e-9`) on exact `2.0R` targets.
- `openSignalConflicts` only checked opposite-direction conflicts on the same timeframe.
- `runShadowEvaluationCycle` hardcoded `minimumRewardRisk: 2`.

## 2. Work Completed
- Added `1e-9` floating-point tolerance in `validateSignalLevels` (`packages/core/src/index.ts`) and `validateRisk`/`assessSignalRisk` (`packages/core/src/risk.ts`).
- Calibrated `assessSignalRisk` with timeframe-specific default holding hours (`1m`–`1d`) and market-aware fee/slippage/funding defaults (`forex` vs `crypto_perpetual`).
- Extended `openSignalConflicts` (`packages/database/src/system-repository.ts`) with `crossTimeframe` and `checkSameDirection` options.
- Updated `apps/worker/src/scanner.ts`: added `1d` to `scanPlans`, wired real candle completeness into `dataQualityState`, passed `timeframe` and `market` to `assessSignalRisk`, enabled cross-timeframe & same-direction conflict checks, and used `resolveStrategyConfig().minRewardRisk` in `runShadowEvaluationCycle`.
- Added unit tests in `packages/core/src/index.spec.ts`.

## 3. Files Changed
- `packages/core/src/index.ts`, `packages/core/src/index.spec.ts`
- `packages/core/src/risk.ts`
- `packages/database/src/system-repository.ts`
- `apps/worker/src/scanner.ts`

## 4. Database Changes
- None.

## 5. Tests Run & Results
- `pnpm build`: **5/5 tasks passed**
- `pnpm typecheck`: **8/8 tasks passed**
- `pnpm --filter @signal-engine/core test -- --run`: **24 files, 129/129 tests passed**
- `pnpm --filter @signal-engine/worker test -- --run`: **4 files, 43/43 tests passed**
- TS/Python Parity (`tests/parity/compare.mjs`): **6/6 strategies `PARITY_OK`**, 96 fixtures, 0 material differences

## 6. Outstanding Problems & Known Limitations
- All 6 core strategies and 3 event strategies remain disabled and unapproved (`enabled=false, approved=false`).

## 7. Resource Impact
- Negligible.
