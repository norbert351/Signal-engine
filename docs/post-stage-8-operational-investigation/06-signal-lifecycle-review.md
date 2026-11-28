# 06 — Signal Generation and Hypothetical Outcome Tracking

**Date (UTC):** `2026-11-28T05:56Z`  
**Safety Invariants:** `0/6` core strategies enabled/approved; `0/3` event strategies enabled; `tradingExecution: false`.

---

## 1. Live Staging Pipeline State

- **Scanner (`processScan`):** [apps/worker/src/scanner.ts](file:///home/deploy/Signal-engine/apps/worker/src/scanner.ts#L83-L85) checks `findEnabledStrategies()`, finds `0` enabled strategies, and exits cleanly with `reason: "no_enabled_strategies"`.
- **Live Signal & Paper Tables:** `signal_records = 0`, `paper_trade_records = 0`, `hypothetical_positions = 0` (expected with `0/6` strategies enabled; `strategy_signals = 1`, `event_signals = 3`, `shadow_signal_evaluations = 38` from prior/shadow evaluations).
- **Shadow Forward Experiments:** `EXP-08` (`2` Accepted `PENDING_OUTCOME`, `13` Rejected) and `EXP-09` (`11` Accepted [`8` `STOP_LOSS_HIT`, `3` `PENDING_OUTCOME`], `95` Rejected) are evaluating candidates and resolving outcomes deterministically.

---

## 2. Lifecycle & Outcome Mechanics Verification

- **Paper-Trade Entry & Partial Exits:** [apps/worker/src/paper-tracker.ts](file:///home/deploy/Signal-engine/apps/worker/src/paper-tracker.ts#L33-L160) enters at the next completed candle open after publication, tracks `remainingPct`, applies round-trip cost (`PAPER_ROUND_TRIP_COST_BPS=12`) and funding (`PAPER_FUNDING_BPS_PER_8H=0`), and resolves expiry cleanly.
- **Intrabar Ambiguity & `1m` LTF Resolution:** When both stop-loss and target are touched in the same bar (`AMBIGUOUS`), `processPaperTrades()` queries completed `1m` candles (`candles.timeframe = "1m"`) to resolve bar order via `resolvePaperBarOrder()`.
- **1m Candle Coverage Gap:** In staging `market_candles`, only the 4 actively ingested symbols (`BTCUSDT`, `ETHUSDT`, `BNBUSDT`, `SOLUSDT`) have `1m` candles (`16,053–16,054` each); the 15 stale symbols have **`0` `1m` candles**, meaning intrabar ambiguity on those 15 symbols cannot be resolved via `1m` LTF until live ingestion is enabled for all 19 symbols.
- **Automated Verification:** `@signal-engine/worker` suite (`5/5` files, `47/47` tests, including `paper-math.spec.ts` `7/7` and `paper-tracker.spec.ts` `3/3`) passed against `se-pg-test`.
