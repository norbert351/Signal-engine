# 03 — Regime and Temporal Breakdown (`EXP-08`)

All regime labels are computed causally at `evaluationTimestamp` using `detectMarketRegimeV2` and `computeCausalShockFeatures`.

---

## 1. Monthly Distribution

| Month | Raw Qualifying Setups | Accepted Candidates | Acceptance Rate |
| :--- | ---: | ---: | ---: |
| `2025-12` | 33 | 12 | 36.4% |
| `2026-01` | 36 | 13 | 36.1% |
| `2026-02` | 33 | 6 | 18.2% |
| `2026-03` | 24 | 4 | 16.7% |
| `2026-04` | 19 | 7 | 36.8% |
| `2026-05` | 19 | 12 | 63.2% |
| `2026-06` | 39 | 14 | 35.9% |
| `2026-07` | 9 | 8 | 88.9% |
| `2026-08` | 22 | 15 | 68.2% |
| `2026-09` | 6 | 6 | 100.0% |
| `2026-10` | 36 | 12 | 33.3% |
| `2026-11` *(partial, thru Nov 20)* | 36 | 9 | 25.0% |
| **Total** | **312** | **118** | **37.8%** |

---

## 2. Market Regime (`trendState` & `structureState`)

| `trendState` | Raw Setups | Raw Share | Accepted | Accepted Share |
| :--- | ---: | ---: | ---: | ---: |
| `STRONG_DOWNTREND` | 175 | 56.1% | 63 | 53.4% |
| `WEAK_DOWNTREND` | 103 | 33.0% | 43 | 36.4% |
| `TRANSITIONING` | 33 | 10.6% | 11 | 9.3% |
| `STRONG_UPTREND` | 1 | 0.3% | 1 | 0.8% |

| `structureState` | Raw Setups | Raw Share | Accepted | Accepted Share |
| :--- | ---: | ---: | ---: | ---: |
| `BEARISH_STRUCTURE` | 126 | 40.4% | 48 | 40.7% |
| `RANGE_STRUCTURE` | 113 | 36.2% | 47 | 39.8% |
| `BULLISH_STRUCTURE` | 70 | 22.4% | 22 | 18.6% |
| `STRUCTURE_TRANSITION` | 3 | 1.0% | 1 | 0.8% |

---

## 3. Volatility Regime (`volatilityState`)

| `volatilityState` | Raw Setups | Raw Share | Accepted | Accepted Share |
| :--- | ---: | ---: | ---: | ---: |
| `HIGH` | 223 | 71.5% | 88 | 74.6% |
| `NORMAL` | 47 | 15.1% | 16 | 13.6% |
| `EXTREME` | 39 | 12.5% | 12 | 10.2% |
| `LOW` | 3 | 1.0% | 2 | 1.7% |

---

## 4. Shock Origin (BTC-Led vs. Non-BTC-Led)

| Shock Origin | Raw Setups | Raw Share | Accepted | Accepted Share | Cluster Attrition |
| :--- | ---: | ---: | ---: | ---: | ---: |
| `BTC_LED` | 242 | 77.6% | 68 | 57.6% | **71.9% rejected** |
| `NON_BTC_ALT` | 70 | 22.4% | 50 | 42.4% | **28.6% rejected** |

`BTC_LED` shocks drive `77.6%` of raw setups, but because multiple alts fire on the same timestamp/cluster, `max_per_cluster = 2` caps them sharply—raising `NON_BTC_ALT` share from `22.4%` (raw) to `42.4%` (accepted).

---

## 5. Direction

- **`LONG`:** `312` raw / `118` accepted.
- **`SHORT`:** `N/A` (frozen `EXP-08` specification evaluates `1h_LONG` only).
