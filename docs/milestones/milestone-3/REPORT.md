# Milestone 3 Report — Signal Lifecycle and Hypothetical Performance Tracking

**Date (UTC):** `2026-11-27T23:20Z`  
**Status:** **Completed**  
**Acceptance Verdict:** **PASSED**

---

## 1. Starting State
- `apps/worker/src/paper-tracker.ts` could leave trades stuck open past `expiresAt` when `bars.length === 0`, hardcoded `fill = target` (ignoring target gap fills), missed stop-loss on the remaining 50% after an LTF-resolved TP1 on the same bar, and wrote `bar.close` + `realized` PnL on `AMBIGUOUS` outcomes.
- `apps/worker/src/scanner.ts` `runShadowEvaluationCycle` never fetched or passed `1m` LTF candles to `evaluateShadowLifecycle`.
- `packages/core/src/trade-outcome.ts` and `shadow-tracker.ts` did not deduplicate `lowerTimeframeCandles`, mutated partial-exit state if LTF `subBars` failed to resolve, and passed `isGapExit = false` on gap targets.

## 2. Work Completed
- Fixed `paper-tracker.ts`: expiry when `bars.length === 0`, directional gap-adjusted target fills (`max(target, barOpen)` / `min(target, barOpen)`), same-bar `STOP_LOSS_HIT` on remaining allocation after LTF-resolved `TARGET_1_HIT`, and `exitPrice: null` / `netReturn: null` on `ambiguous_intrabar`.
- Wired `1m` LTF candle loading into `runShadowEvaluationCycle` (`apps/worker/src/scanner.ts`).
- Deduplicated `lowerTimeframeCandles`, snapshotted partial-exit state before LTF `subBars` evaluation, and passed `tp1Fill.isGap` / `tp2Fill.isGap` in `trade-outcome.ts` and `shadow-tracker.ts`.
- Added `apps/worker/src/paper-tracker.spec.ts` (3 tests covering expiry, `AMBIGUOUS` null PnL, and LTF TP1 + same-bar SL).

## 3. Files Changed
- `apps/worker/src/paper-tracker.ts`
- `apps/worker/src/paper-tracker.spec.ts` (new)
- `apps/worker/src/scanner.ts`
- `packages/core/src/trade-outcome.ts`
- `packages/core/src/shadow-tracker.ts`

## 4. Database Changes
- None.

## 5. Tests Run & Results
- `pnpm build`: **5/5 tasks passed**
- `pnpm typecheck`: **8/8 tasks passed**
- `pnpm --filter @signal-engine/core test -- --run`: **24 files, 129/129 tests passed**
- `pnpm --filter @signal-engine/worker test -- --run`: **5 files, 46/46 tests passed**

## 6. Outstanding Problems & Known Limitations
- `EXP-08` (`b62f70677f206c08`) and `EXP-09` (`f97254aabcaeb0b8`) remain untouched; `EXP-08` cron is still skipped by host swap pressure (`free_swap_mb=17`).

## 7. Resource Impact
- Minimal (`1m` LTF candle fetch in `runShadowEvaluationCycle` only runs when open shadow evaluations exist).
