# Signal Identity Contract (Stage 4)

**Module:** [packages/core/src/signal-pipeline.ts](file:///home/deploy/Signal-engine/packages/core/src/signal-pipeline.ts)  
**Version:** `sig-id-v1`

---

## 1. Deterministic Signal Identity (`signalKey`)
`computeSignalIdentity()` computes `sig_<32-hex>` via SHA-256 over:
`eventKey | strategyId | v{strategyVersion} | direction | setupConfigHash | instrument | timeframe | sig-id-v1`

## 2. Guarantees
- **Scan-Timestamp Independence:** `signalKey` never includes `Date.now()` or the current scan candle timestamp.
- **Replay & Restart Stability:** Replaying historical data or restarting workers produces identical `signalKey` values.
- **Database Uniqueness:** Enforced by `strategy_signals.signal_key UNIQUE` and `strat_sig_event_strat_uq (event_key, strategy_id, strategy_version, direction, timeframe)`.
- **Multi-Strategy Support:** Different strategies consuming the same `eventKey` receive distinct `signalKey`s; the same strategy cannot emit a second signal from the same `eventKey`.
