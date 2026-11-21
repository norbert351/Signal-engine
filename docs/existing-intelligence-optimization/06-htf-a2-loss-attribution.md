# 06 — HTF-A2 Loss Attribution

Loss attribution across the frozen `HTF-A2-TREND-PULLBACK-SHORT` baseline (`433` accepted trades in `stage_a_ablation_and_attribution.json` / `435` in pre-sync diagnostic; exact `433` baseline verified):

## 1. Primary Loss Drivers Identified
1. **Weak Trend / Low ADX (`ADX < 20` & `WEAK_DOWNTREND`):**
   - `4h WEAK_DOWNTREND` (`n=188`): `PF = 0.7347`, `NetR = -0.1747R` vs `STRONG_DOWNTREND` (`n=162`): `PF = 1.6018`, `NetR = +0.3127R`.
   - `ADX < 20` (`n=160`): `PF = 0.7684`, `NetR = -0.1550R` vs `ADX >= 30` (`n=138`): `PF = 1.6904`, `NetR = +0.3459R`.
2. **Opposing 4h Market Structure (`up` / `BULLISH_STRUCTURE`):**
   - `struct4h.trend === "up"` (`n=68`): `PF = 0.8187`, `NetR = -0.1159R`.
   - `regime4h.structureState === "BULLISH_STRUCTURE"` (`n=58`): `PF = 0.6442`, `NetR = -0.2412R`.
3. **1D Ranging / Neutral MTF Context:**
   - `regime1d.trendState === "RANGING"` (`n=29`): `WR = 20.69%`, `PF = 0.4112`, `NetR = -0.4896R`.
   - `mtfHigherBias === "NEUTRAL"` (`n=103`): `PF = 0.9547`, `NetR = -0.0286R`.
4. **Opposing BTC Regime:**
   - When `btcRegime4h.trendState` is `WEAK_DOWNTREND` (`n=60`, `NetR=-0.4554R`), `WEAK_UPTREND` (`n=34`, `NetR=-0.1436R`), `RANGING` (`n=25`, `NetR=-0.3485R`), or `STRONG_UPTREND` (`n=18`, `NetR=-0.3175R`), altcoin shorts underperform severely compared to `STRONG_DOWNTREND` (`n=134`, `PF=2.0824`, `NetR=+0.5183R`).
   - Note: `BTC_LED` shock events (`n=26`) were actually profitable (`PF=2.8347`, `NetR=+0.4409R`) for shorts!
5. **Tight Structural Stops (`< 1.5%` stop distance):**
   - `stopDistPct < 1.5%` (`n=28`): `WR = 17.86%`, `PF = 0.3555`, `NetR = -0.5869R` (high cost drag + 4h noise stop-outs).
6. **Correlated Altcoin Clustering & Consecutive-Loss Streaks:**
   - Default `cooldownAfterConsecutiveLosses=2` and no correlation exposure scaling allowed correlated short positions to compound losses during market-wide squeezes, driving `35.50%` max drawdown.
7. **Worst Symbols:** `BTCUSDT` (`PF=0.3571, -0.5801R`), `NEARUSDT` (`PF=0.48, -0.3670R`), `TRXUSDT` (`PF=0.6063, -0.3024R`).
