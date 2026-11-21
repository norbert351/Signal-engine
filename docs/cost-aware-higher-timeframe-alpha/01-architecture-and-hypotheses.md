# 01 — Architecture Audit and Pre-Registered HTF Hypotheses

**Branch:** `research/cost-aware-higher-timeframe-alpha` (from `research/five-strategy-failure-analysis` @ `a328a93775754fb825ded6f8341970d42029ed9d`)  
**Dataset:** `extended_crypto_19_dataset_v2.json` (`SHA-256: b1aaea032388c82baafb9759247f5e42e878f4be77cbdcbd0b6f1127931459c6`)  
**Independent Running Experiment Preserved:** `EXP-08-FORWARD-SHADOW-V1` (`RUNNING`, `b62f70677f206c08`, `started_at = 2026-11-21 08:09:40.278+00`)

---

## 1. Cost-Aware Economic Motivation

Prior `1h` failure analysis (`a328a93`) demonstrated that `20 bps` round-trip costs consume **`0.144R` to `0.220R` per trade** on `1h` stops (~`1%`). Moving primary setup detection to **`4h` (`ATR_4h` stops `1.5×–1.8×`)** with **`1d` structural context** reduces `20 bps` cost drag to **`0.042R–0.102R` per trade** (a `60%–75%` reduction).

---

## 2. Twelve Pre-Registered Hypotheses (`4` Families × `3` Hypotheses)

Implemented in [htf-alpha-engine.ts](file:///home/deploy/Signal-engine/packages/core/src/htf-alpha-engine.ts):

- **Family A — Higher-Timeframe Trend Continuation (`4h` + `1d`):**
  1. `HTF-A1-TREND-PULLBACK-LONG`: `1d` bullish + `4h` EMA20>EMA50 pullback & reclaim (`1.5*ATR_4h` stop, `2.0R`, `120h` max).
  2. `HTF-A2-TREND-PULLBACK-SHORT`: `1d` bearish + `4h` EMA20<EMA50 rally & bearish reclaim (`1.5*ATR_4h` stop, `2.0R`, `120h` max).
  3. `HTF-A3-DEEP-STRUCTURAL-RECLAIM`: `LONG`/`SHORT` `1d`-aligned deeper EMA20 touch + `1.8*ATR_4h` stop (`2.2R`, `144h` max).
- **Family B — Higher-Timeframe Breakout & Retest (`4h` + `1d`):**
  4. `HTF-B1-RANGE-BREAKOUT-RETEST`: `20`-bar `4h` range (`<= 6.5*ATR_4h`), `1.2×` volume breakout + completed retest hold (`1.5*ATR_4h` stop).
  5. `HTF-B2-DIRECT-COMPRESSION-BO`: Tight `16`-bar `4h` box (`<= 4.5*ATR_4h`) + `1.4×` volume displacement breakout (`1.6*ATR_4h` stop).
  6. `HTF-B3-1D-ALIGNED-BO-RETEST`: `HTF-B1` restricted to strict `1d` EMA trend alignment (`1.8*ATR_4h` stop).
- **Family C — Structural Support & Resistance Reversal (`4h` + `1d`):**
  7. `HTF-C1-TREND-ALIGNED-SR-REV`: `4h` multi-touch S/R rejection (`>= 40%` wick) aligned with `1d` trend (`1.5*ATR_4h` stop).
  8. `HTF-C2-COUNTERTREND-SR-EXTREME`: Counter-trend `4h` multi-touch S/R rejection at extreme `RSI_14` (`<= 35` / `>= 65`).
  9. `HTF-C3-DAILY-LEVEL-REJECTION`: Rejection off `24`-bar `1d` swing high/low confirmed on `4h` (`1.6*ATR_4h` stop).
- **Family D — Higher-Timeframe Liquidity & Displacement (`4h` + `1d`):**
  10. `HTF-D1-SWEEP-RECLAIM-DISPLACE`: `4h` `analyzeLiquidity` sweep (`REJECTION`) + body displacement (`>= 40%` range, `>= 1.0*ATR_4h`).
  11. `HTF-D2-MAJOR-POOL-SWEEP-1D`: Sweep of `EQH`/`EQL`/`PDH`/`PDL` only with non-opposing `1d` bias (`1.6*ATR_4h` stop).
  12. `HTF-D3-SWEEP-EXHAUSTION-CONTRA`: Volume-backed (`>= 1.4×`) `4h` liquidity sweep + displacement.
