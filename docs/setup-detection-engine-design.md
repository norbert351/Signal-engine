# Setup Detection Engine Design (Stage 4)

**Date:** 2026-11-20  
**Module:** [setup-detector.ts](file:///home/deploy/Signal-engine/packages/core/src/setup-detector.ts)

---

## 1. Architecture & Lifecycle
- **Setup Families (`6`):** `TREND_CONTINUATION`, `BREAKOUT_RETEST`, `SR_REJECTION`, `MARKET_STRUCTURE_CONTINUATION`, `REVERSAL`, `VOLATILITY_EXPANSION`.
- **Lifecycle State Machine:** `DETECTED -> DEVELOPING -> CONFIRMED -> INVALIDATED | EXPIRED | EVALUATED`, with full timestamped `SetupTransition[]` audit history.
- **Deduplication:** Deterministic `setupId` (`stp_<sha256_prefix>`) keyed on `(symbol, timeframe, family, direction, detectedAt)`.
- **Authority:** A detected setup is a research/evaluation candidate, **not** an executable trade signal. AI never invents setup conditions.
