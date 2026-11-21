# 05 — Forward Data Quality and Integrity

**Implementation:** `validateForwardCandles()` in [forward-shadow-engine.ts](file:///home/deploy/Signal-engine/packages/core/src/forward-shadow-engine.ts)

---

## 1. Data Quality States & Controls
- **States:** `HEALTHY`, `PARTIAL`, `STALE`, `INVALID`, `UNAVAILABLE`, `RECOVERING`.
- **Provider:** Binance USD-M public `/fapi/v1/klines` (`19` active symbols; `0` Twelve Data credits; `0` exchange trading credentials).
- **Hard Rejections:**
  - `TONUSDT` permanently blocked (`UNAVAILABLE`, `TONUSDT_DISABLED`).
  - Incomplete candles (`!candle.complete`) rejected.
  - Future timestamps (`closeTime > nowMs`) rejected.
  - Duplicate `openTime` bars deduplicated.
  - Non-positive OHLC or negative volume marked `INVALID`.
  - Stale feeds (`nowMs - latest.closeTime > 2h`) or pre-experiment bars (`latest.closeTime <= experimentStartedAtMs`) marked `STALE` and never evaluated.
  - Missing bar gaps flagged as `PARTIAL` (never forward-filled).
