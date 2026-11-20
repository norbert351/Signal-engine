# Multi-Market Data Quality Report (Stage 1)

**Date:** 2026-11-20  
**Module:** [validation.ts](file:///home/deploy/Signal-engine/packages/market-data/src/validation.ts)

---

## 1. Eligibility Rules by Data-Quality State

| State | Technical Analysis | Regime & MTF | Backtesting | Signal Generation |
|---|---|---|---|---|
| `HEALTHY` | Eligible | Eligible | Eligible | Eligible |
| `DELAYED` | Advisory warning | Advisory warning | Excluded unless labelled | Hard-blocked if required HTF delayed |
| `INCOMPLETE` | Partial only | `INSUFFICIENT_EVIDENCE` if `< 60` bars | Excluded | Hard-blocked |
| `STALE` | Blocked | `UNCERTAIN` (`strength = 0`) | Excluded | **Hard-blocked** |
| `INVALID` | Blocked | `UNCERTAIN` (`strength = 0`) | Excluded | **Hard-blocked** |
| `UNAVAILABLE` | Blocked | `UNCERTAIN` (`strength = 0`) | Excluded | **Hard-blocked** |

- All `76` crypto streams in `full_crypto_19_dataset.json` passed `validateCandleIntegrity()` and `assessMarketDataQuality()` with `HEALTHY` (`100%` completeness).
- Normal forex weekend closures (`Fri 21:00 UTC` – `Sun 22:00 UTC`) are handled by `isForexMarketClosed()` and never flagged as missing-candle defects.
