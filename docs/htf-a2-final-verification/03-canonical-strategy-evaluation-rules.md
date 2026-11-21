# 03 — Canonical Strategy Evaluation Rules (`HTF-A2 BFG_SL_MIN15__R6`)

Implemented in `packages/core/src/htf-alpha-engine.ts` (`evaluateCanonicalHtfA2Bfg`, `HTF_A2_BFG_FROZEN_SPEC`, `HTF_A2_BFG_CONFIG_HASH = f97254aabcaeb0b8`):
1. **Completed-Candle Causality:** Only `complete === true` candles with `closeTime <= evaluationTimestamp`.
2. **Primary `4h` Trend Pullback Short (`HTF-A2` v1.0.0):** `1d` bearish bias, `4h` `EMA20 < EMA50`, `close < EMA20`, `close < open`, 3-bar pullback into `[EMA20 - 0.5*ATR, EMA50 + 0.5*ATR]`, `32 <= RSI(14) <= 58`, `stop = max(swingHigh4 + 0.4*ATR, close + 1.5*ATR)`, `rrTarget = 2.0`, `maxHoldHours = 120`.
3. **Market Structure (`B`):** `struct4h.trend !== "up"` and no `CHOCH_UP` in last 6 bars.
4. **MTF Alignment (`F`):** `mtf.higherTimeframeBias === "BEARISH"`, `mtf.structuralAlignment` not `CONFLICTING_STRUCTURE` / `COUNTERTREND_MOVEMENT`, `regime1d.trendState !== "RANGING"`.
5. **Cross-Market BTC (`G`):** `btcRegime4h.trendState !== "STRONG_UPTREND"`.
6. **Stop-Loss Invalidation (`EMPEROR-SL-INVALIDATION-01`):** `stopDistPct >= 1.5%`.
7. **Parity Regression Test:** Added in `packages/core/src/htf-alpha-engine.spec.ts` verifying `evaluateCanonicalHtfA2Bfg` matches `evaluateHtfHypothesesAt4hBar` and `EXP09_FROZEN_CONFIG_HASH === HTF_A2_BFG_CONFIG_HASH`.
