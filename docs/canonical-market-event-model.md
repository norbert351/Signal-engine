# Canonical Market Event Model (Stage 1)

**Module:** [packages/core/src/market-events.ts](file:///home/deploy/Signal-engine/packages/core/src/market-events.ts)  
**Version:** `evt-v1`

---

## 1. Canonical Event Types
Twelve first-class market event types are represented independently of any strategy:
- `BREAK_OF_STRUCTURE`, `CHANGE_OF_CHARACTER`
- `LIQUIDITY_SWEEP`, `EQUAL_HIGHS`, `EQUAL_LOWS`
- `SUPPORT_REJECTION`, `RESISTANCE_REJECTION`
- `SUPPLY_ZONE_CREATED`, `DEMAND_ZONE_CREATED`
- `VOLATILITY_EXPANSION`, `RANGE_BREAKOUT`, `TREND_TRANSITION`

## 2. Deterministic Event Identity (`eventKey`)
`computeCanonicalEventKey()` computes `evt_<32-hex>` using SHA-256 over:
`instrument | provider | eventType | timeframe | direction | normalizeEventPrice(instrument, structuralLevel) | originTimestamp | confirmationTimestamp | parentEventKey | detectionVersion`

- **No Scan Timestamp:** Current scanner execution time is never included in `eventKey`.
- **Normalized Price Precision:** Uses `pricePrecisionFor(symbol)` via `normalizeEventPrice()` to eliminate floating-point serialization drift.
- **Persistent Stability:** Re-scanning the same BOS or CHoCH across subsequent candles produces the exact same `eventKey`.

## 3. Forward-Only Lifecycle & Expiry
States: `DETECTED -> CONFIRMED -> ACTIVE -> CONSUMED | INVALIDATED | EXPIRED | SUPERSEDED`.
- `canTransitionEventState()` and `transitionMarketEvent()` enforce forward-only transitions; terminal states (`CONSUMED`, `INVALIDATED`, `EXPIRED`, `SUPERSEDED`) cannot transition backwards.
- All transitions are persisted in append-only `market_event_transitions` without mutating original detection evidence.
- `defaultEventExpiryMs(eventType, timeframe)` assigns causal TTLs (e.g., `6` bars for `LIQUIDITY_SWEEP` and `VOLATILITY_EXPANSION`, `16` bars for `CHANGE_OF_CHARACTER`, `24` bars for `BREAK_OF_STRUCTURE`).
