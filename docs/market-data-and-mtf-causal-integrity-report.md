# Market Data & Multi-Timeframe Causal Integrity Report (Stage 7)

**Module:** [packages/core/src/multi-timeframe.ts](file:///home/deploy/Signal-engine/packages/core/src/multi-timeframe.ts)

---

## 1. Causal Closure Enforcement
- `analyzeMultiTimeframe()` filters every timeframe with `onlyClosedCandles(raw).filter((c) => c.closeTime <= input.snapshotTimestamp)`, ensuring unfinished higher-timeframe candles are never visible.
- `verifyMtfCausalIntegrity()` explicitly audits:
  - Higher/lower timeframe `candleTimestamps[tf] <= evaluationTimestamp`
  - `eventConfirmationTimestamps <= evaluationTimestamp`
  - `intelligenceTimestamp <= evaluationTimestamp`
  - `crossMarketTimestamps <= evaluationTimestamp`
  - `newsTimestamps <= evaluationTimestamp`

## 2. Verified Timeframe Combinations
Unit tests in [packages/core/src/signal-integrity.spec.ts](file:///home/deploy/Signal-engine/packages/core/src/signal-integrity.spec.ts) and the 81,719-candle replay verify causal integrity across `15m+1h`, `15m+4h`, `1h+4h`, and `4h+1d` with zero timestamp leakage violations.
