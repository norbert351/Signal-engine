# Deterministic Market-Event Replay Report (Stage 10)

**Date:** 2026-11-20  
**Script:** [scripts/run_canonical_event_replay.mjs](file:///home/deploy/Signal-engine/scripts/run_canonical_event_replay.mjs)  
**Frozen Dataset:** `full_crypto_19_dataset.json` (`81,719` candles, `19` crypto symbols, `15m`/`1h`/`4h`/`1d`)  
**SHA-256:** `bb96721fc06e6b51cd21da3c08ecaffd69cf6edac9b742efb1a6341b65719d45`

---

## 1. Two-Pass Determinism & Integrity Verification
| Check | Pass 1 vs Pass 2 Result |
|---|---|
| `identicalEventKeys` | `true` |
| `identicalSignalKeys` | `true` |
| `identicalCounts` | `true` |
| `duplicateEventCount` | `0` |
| `duplicateSignalCount` | `0` |
| `mtfLeakageViolations` | `0` |

## 2. Replay Counts (Per Full Pass)
- **Total Candles:** `81,719` (`19` symbols)
- **Total Unique Canonical Events:** `209,282`
  - `BREAK_OF_STRUCTURE`: `15,325`
  - `CHANGE_OF_CHARACTER`: `2,110`
  - `LIQUIDITY_SWEEP`: `155,256`
  - `EQUAL_HIGHS`: `2,769`
  - `EQUAL_LOWS`: `2,708`
  - `SUPPORT_REJECTION`: `11,740`
  - `RESISTANCE_REJECTION`: `9,789`
  - `RANGE_BREAKOUT`: `3,533`
  - `TREND_TRANSITION`: `5,832`
  - `VOLATILITY_EXPANSION`: `220`
- **Duplicate Event Detections Prevented:** `9,481,161`
- **Strategy Setups Evaluated:** `24,545`
- **Eligible Shadow Candidates / Unique Signals:** `2,837` (`0` ambiguous intrabar outcomes)
- **Rejected Candidates:** `21,708`
  - `REENTRY_COOLDOWN_ACTIVE`: `10,962`
  - `RISK_VALIDATION_FAILED`: `7,434`
  - `DUPLICATE_EVENT`: `3,312`
- **Re-Entry Evaluations (on new qualifying events):** `2,727`
- **Expired Events at Dataset End:** `208,733` (`invalidatedEventCount: 0`)
- **Correlated Market Event Clusters Detected:** `1,651`
