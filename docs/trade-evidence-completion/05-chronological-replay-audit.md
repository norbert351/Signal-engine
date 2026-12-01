# 05. Chronological Replay Independent Audit

**Module:** `packages/core/src/chronological-equity-replay.ts`  
**Tests:** `packages/core/src/trade-evidence-completion.spec.ts` (`Workstream C`)

## 1. Event Ordering & Overlap Verification

- **Admission Order:** `(entryMs, symbol, exitMs, tradeId)` — enforces `maxConcurrentOpen = 5` and `maxSameDirection = 2` using `active.exitMs > candidate.entryMs`, so simultaneous exit and entry at timestamp `T` properly releases capacity.
- **Equity Progression Order:** `(exitMs, entryMs, symbol, tradeId)`.
- **Adversarial Fixtures Verified:**
  - Simultaneous 3rd `LONG` (+50R overflow) rejected at admission and excluded from equity curve.
  - Duplicate `tradeId` (+99R) rejected (`DUPLICATE_TRADE_ID`).
  - Simultaneous exit & entry at `10:00:00Z` admitted cleanly.
  - Zero initial risk, negative prices, missing exit timestamps, and incomplete trades safely excluded/rejected.
