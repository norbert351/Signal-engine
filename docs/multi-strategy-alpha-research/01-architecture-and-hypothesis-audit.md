# 01 — Architecture Audit and Five Strategy Hypothesis Specifications

**Branch:** `research/multi-strategy-predictive-alpha` (from verified `research/exp08-frequency-analysis` @ `5ba83f6`)  
**Independent Running Experiment Preserved:** `EXP-08-FORWARD-SHADOW-V1` (`RUNNING`, `b62f70677f206c08`)

---

## 1. Reusable Infrastructure Audit

Rather than duplicating engines, the multi-strategy predictive alpha module ([multi-strategy-alpha.ts](file:///home/deploy/Signal-engine/packages/core/src/multi-strategy-alpha.ts)) directly reuses:
- **Indicators:** `ema`, `atr`, `rsi`, `bollinger` ([indicators.ts](file:///home/deploy/Signal-engine/packages/core/src/indicators.ts))
- **Liquidity & Structure:** `analyzeLiquidity` (`EQH`, `EQL`, `SWING_HIGH`, `SWING_LOW`, `LiquiditySweepEvent`) ([market-structure.ts](file:///home/deploy/Signal-engine/packages/core/src/market-structure.ts))
- **Regime Engine:** `detectMarketRegimeV2` ([regime-engine-v2.ts](file:///home/deploy/Signal-engine/packages/core/src/regime-engine-v2.ts))
- **Level Validation & Deterministic Hashing:** `validateSignalLevels`, `rewardRisk`, `deterministicHexHash` ([index.ts](file:///home/deploy/Signal-engine/packages/core/src/index.ts), [news-intelligence.ts](file:///home/deploy/Signal-engine/packages/core/src/news-intelligence.ts))
- **Outcome & Cost Engines:** `simulateTradeOutcome` (`outcome-v3`) & `COST_MODELS` (`cost-v1-10bps`, `cost-v2-20bps`, `cost-v3-30bps`, `cost-v4-50bps`, `cost-v2-tiered`) ([trade-outcome.ts](file:///home/deploy/Signal-engine/packages/core/src/trade-outcome.ts), [cost-model.ts](file:///home/deploy/Signal-engine/packages/core/src/cost-model.ts))
- **Portfolio, Dependence & Qualification:** `simulateClusterAwarePortfolio`, `assignCausalShockClusters`, `analyzeTradeDependence`, `evaluateQualificationMaturity`

---

## 2. Five Pre-Registered Independent Strategy Families

All five strategies evaluate **completed** `1h` candles (`complete === true`) with **causally aggregated `4h` context** (`buildCausal4hCandles`) and **15m** optional LTF precision for `outcome-v3`, targeting `R:R = 2.0`, `baseRiskPerTradePct = 1.0%`, and `cost-v2-20bps` baseline:

1. **`ALPHA-TREND-PULLBACK-V1` (v1.0.0 — Trend Continuation & Pullback)**
   - **Timeframes:** `4h` EMA20/EMA50 directional bias + `1h` pullback to EMA20 above/below EMA50.
   - **LONG / SHORT:** `4h` aligned trend + `1h` 3-bar pullback into `EMA20 ± 0.35*ATR` + reclaim close + `RSI(14)` in `[45, 68]` (`LONG`) or `[32, 55]` (`SHORT`).
   - **Stop / Target / Hold:** `6`-bar swing low/high `∓ 0.5*ATR`, `2.0R` target, `48h` max hold.
   - **Invalidations:** Close beyond `EMA50` or swing extreme break.

2. **`ALPHA-LIQUIDITY-SWEEP-V1` (v1.0.0 — Liquidity Sweep & Reversal)**
   - **Timeframes:** `4h` macro context + `1h` structural sweep (`analyzeLiquidity` lookback `30`, `80`-bar window).
   - **LONG / SHORT:** Sweeps `sellside` (`LONG`) or `buyside` (`SHORT`) swing/EQH/EQL with `outcome === "REJECTION"`, `range >= 0.8*ATR`, `body >= 0.35*range`, rejection wick `>= 0.35*range`. (Prevents treating arbitrary wicks as sweeps.)
   - **Stop / Target / Hold:** Sweep wick extreme `∓ 0.5*ATR`, `2.0R` target, `36h` max hold.

3. **`ALPHA-BREAKOUT-RETEST-V1` (v1.0.0 — Breakout & Retest)**
   - **Timeframes:** `4h` non-opposing bias + `1h` `24`-bar range (`width <= 7*ATR`).
   - **LONG / SHORT:** Volume-confirmed (`>= 1.2×` 20-bar avg) closed-candle breakout `1–3` bars prior + completed-candle retest holding broken boundary (`±0.5*ATR`) in breakout direction. (Avoids intrabar breakouts.)
   - **Stop / Target / Hold:** Retest/boundary extreme `∓ 0.5*ATR`, `2.0R` target, `48h` max hold.

4. **`ALPHA-SR-REJECTION-V1` (v1.0.0 — Support & Resistance Rejection)**
   - **Timeframes:** `4h` non-opposing trend filter + `1h` multi-touch S/R clusters (`>= 2` prior swing touches within `0.4*ATR`).
   - **LONG / SHORT:** Price tests multi-touch zone with `>= 45%` rejection wick, directional close, and `RSI < 55` (`LONG`) / `RSI > 45` (`SHORT`). (Avoids single-pivot arbitrary S/R.)
   - **Stop / Target / Hold:** Rejection extreme `∓ 0.5*ATR`, `2.0R` target, `36h` max hold.

5. **`ALPHA-VOL-COMPRESSION-V1` (v1.0.0 — Volatility Compression & Expansion)**
   - **Timeframes:** `4h` non-opposing bias + `1h` BB(20,2) width bottom quartile (`72`-bar lookback) & `ATR(14) < 0.95*SMA20(ATR)`.
   - **LONG / SHORT:** Expansion bar (`range >= 1.5*ATR`, `body >= 0.55*range`, `volume >= 1.3×` avg) closing outside BB upper (`LONG`) or lower (`SHORT`). (Expansion alone is never directional.)
   - **Stop / Target / Hold:** Opposite expansion extreme / `1.2*ATR`, `2.0R` target, `36h` max hold.
