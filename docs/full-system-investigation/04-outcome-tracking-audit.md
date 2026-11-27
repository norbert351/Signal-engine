# 04 — Hypothetical Outcome Tracking Audit (Area C)

**Files Audited:**
- `packages/core/src/trade-outcome.ts` (`outcome-v3`)
- `packages/core/src/shadow-tracker.ts`
- `apps/worker/src/paper-tracker.ts`, `paper-math.ts`, `paper-math.spec.ts`
- `apps/worker/src/scanner.ts`

---

## 1. What Is Working

1. **Core Outcome Engine (`trade-outcome.ts`, `shadow-tracker.ts`):** Implements LONG/SHORT entry-touch, SL/TP1/TP2, partial exits, trailing/breakeven stops, cost/slippage/funding deductions, and `AMBIGUOUS_INTRABAR` classification (`exitPrice: null`, `netReturnPct: null`, `resolved: false`, `ambiguous: true`) when SL and TP collide without LTF resolution.
2. **Paper Math Helper (`paper-math.ts`):** `resolvePaperBarOrder` (added in `3966ba6`) resolves `TARGET_FIRST` / `STOP_FIRST` using chronological `1m` LTF candles and returns `AMBIGUOUS` when LTF candles are missing or collide within the same `1m` bar.

---

## 2. Defects & Gaps Found

| ID | Severity | Location | Finding |
|---|---|---|---|
| OT-01 | **Critical** | `apps/worker/src/paper-tracker.ts:82-85,175` | **Stuck Open Trades Past Expiry:** `bars` is queried with `lte(candles.closeTime, lockedSignal.expiresAt)`. When no new bars exist before `expiresAt`, `if (!bars.length) return { closed: 0, partial: 0 };` returns early at line 85, so expiry at line 175 is **never reached**. |
| OT-02 | **Critical** | `apps/worker/src/paper-tracker.ts:112-172` | **Missed Stop-Loss After LTF-Resolved TP1:** When `resolvePaperBarOrder` returns `TARGET_FIRST` via LTF (both `stopLoss` and `tp1` hit on the parent bar, `tp1` first), the loop fills `tp1` (50%), breaks because `tp2` wasn't hit, and advances `processedThrough` past the bar **without** filling `stopLoss` on the remaining 50%. |
| OT-03 | **High** | `apps/worker/src/paper-tracker.ts:128-135,195` | **PnL Pollution on `AMBIGUOUS`:** Unlike `shadow-tracker.ts`/`trade-outcome.ts`, `paper-tracker.ts` closes `AMBIGUOUS` trades with `exitPrice = String(bar.close)` and `netReturn = String(realized)` instead of `null`, polluting paper performance stats. |
| OT-04 | **High** | `apps/worker/src/paper-tracker.ts:154` | **Ignored Target Gap Fills:** `STOP_FIRST` adjusts for gaps (`min(stop, barOpen)` / `max(stop, barOpen)`), but target fills hardcode `const fill = target;` instead of `barOpen` when price gaps past target. |
| OT-05 | **High** | `apps/worker/src/scanner.ts:593-609` | **Shadow Tracker Missing 1m LTF Candles:** `runShadowEvaluationCycle` never fetches or passes `lowerTimeframeCandles` (`1m`) to `evaluateShadowLifecycle`, despite the comment at line 241. |
| OT-06 | **Medium** | `packages/core/src/trade-outcome.ts:495-508`, `shadow-tracker.ts:316-343` | **LTF Partial-Hit Mutation Before `AMBIGUOUS_INTRABAR`:** If `subBars` hits `TP1` (mutating `tp1Hit`/`exitLegs`/`transitions`) and then fails to resolve `TP2` or `SL` (e.g., missing `1m` bars), execution falls back to `AMBIGUOUS_INTRABAR` with mutated partial-exit state. |
| OT-07 | **Medium** | `packages/core/src/trade-outcome.ts:262-264`, `shadow-tracker.ts:172-174` | `subsequentCandles` is deduplicated by `openTime`, but `lowerTimeframeCandles` is not deduplicated. |
| OT-08 | **Low** | `packages/core/src/trade-outcome.ts:524,528,534` | `addExitLeg` receives `isGapExit = false` even when `tp1Fill.isGap` / `tp2Fill.isGap` is `true`. |
| OT-09 | **Low** | `packages/core/src/shadow-tracker.ts:230,505` | `evaluateShadowLifecycle` only triggers `EXPIRED` if a closed bar has `bar.closeTime > input.expiresAt`, leaving signals un-expired if no post-expiry candle has arrived yet. |

---

## 3. Missing Tests

- `apps/worker/src/paper-tracker.ts` (`processPaperTrades`) has **zero** unit/integration tests (missing coverage for expiry with 0 new bars, target gap fills, `TARGET_FIRST` + same-bar `SL` on remaining 50%, `AMBIGUOUS` handling).
- `trade-outcome.ts` / `shadow-tracker.ts` missing tests for duplicate `1m` LTF candles and LTF partial-hit fallback atomicity.
