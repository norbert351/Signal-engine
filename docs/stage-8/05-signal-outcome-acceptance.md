# 05 — Signal Outcome Tracking Acceptance (Phase F)

**Date (UTC):** `2026-11-27T23:39Z`

---

## 1. Outcome Tracking Verification

Both the **Paper Tracker** (`apps/worker/src/paper-tracker.ts`, `paper-math.ts`) and **Shadow Tracker** (`packages/core/src/shadow-tracker.ts`, `trade-outcome.ts`) were audited and verified:

| Scenario | Verified Behavior | Evidence |
|---|---|---|
| **Hypothetical Entry & LONG/SHORT Math** | Next completed candle open (paper) or entry touch (shadow); directional LONG/SHORT return with cost & funding | `paper-math.spec.ts` (7/7), `risk-outcome-portfolio.spec.ts` |
| **Price Gaps (Stop & Target)** | Stop gaps fill at `min(stop, barOpen)` / `max(stop, barOpen)`; target gaps fill at `max(target, barOpen)` / `min(target, barOpen)` | `paper-tracker.ts:154,195`, `trade-outcome.ts` |
| **Partial Exits & Remaining Exposure** | TP1 fills configured allocation (e.g., 50%); remaining 50% stays tracked against SL & TP2 | `paper-tracker.spec.ts`, `shadow-lifecycle.spec.ts` |
| **LTF TP1 + Same-Bar SL** | `paper-tracker.ts` resolves remaining 50% against `stop` on same bar after LTF `TARGET_FIRST` | `paper-tracker.spec.ts` (3/3 passed) |
| **Intrabar Ambiguity & Missing 1m LTF** | Records `AMBIGUOUS_INTRABAR` / `ambiguous_intrabar` with `exitPrice: null` and `netReturn: null` (never fabricates PnL) | `paper-tracker.spec.ts`, `shadow-lifecycle.spec.ts` (5/5) |
| **Expiry When `bars.length === 0`** | Closes open paper trades past `expiresAt` using last completed bar or entry fallback | `paper-tracker.spec.ts` |
| **Duplicate Candles & Future Leakage** | `subsequentCandles` & `lowerTimeframeCandles` deduplicated by `openTime`; only `closeTime > evaluatedAt` considered | `trade-outcome.ts`, `shadow-tracker.ts` |
| **1m LTF in Shadow Cycle** | `runShadowEvaluationCycle` (`apps/worker/src/scanner.ts`) fetches `1m` LTF candles for non-`1m` signals | `apps/worker/src/scanner.ts:601-618` |
