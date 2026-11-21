# 08 — Market Regime Analysis (`BFG_SL_MIN15__R6`, `regime-engine-v2`)

## Breakdown Across Regime v2 Dimensions (`n = 334`)
- **4h Trend State:**
  - `STRONG_DOWNTREND` (`n=162`): `WR=50.62%`, `PF=1.6722`, `NetR=+0.3386R`
  - `WEAK_DOWNTREND` (`n=141`): `WR=38.30%`, `PF=0.9461`, `NetR=-0.0311R` (improved from `0.7347 / -0.1747R` in baseline)
  - `TRANSITIONING` (`n=22`): `WR=45.45%`, `PF=1.4964`, `NetR=+0.2645R`
  - `RANGING` (`n=9`): `WR=44.44%`, `PF=1.4803`, `NetR=+0.2793R`
- **4h Volatility State:** `NORMAL` (`n=173, PF=1.3610`), `HIGH` (`n=71, PF=1.7367`), `EXTREME` (`n=5, PF=999, +0.8552R`), `LOW` (`n=85, PF=0.9601, -0.0260R`).
- **4h Structure State:** `BEARISH_STRUCTURE` (`n=164, PF=1.2601`), `RANGE_STRUCTURE` (`n=147, PF=1.4327`), `STRUCTURE_TRANSITION` (`n=23, PF=1.1357`), **`BULLISH_STRUCTURE` (`n=0` — completely eliminated by `B_MARKET_STRUCTURE`)**.
- **1d Trend State:** `STRONG_DOWNTREND` (`n=133, PF=1.7081`), `WEAK_DOWNTREND` (`n=101, PF=1.3114`), `TRANSITIONING` (`n=100, PF=0.9462`), **`RANGING` (`n=0` — eliminated by `F_MTF_ALIGNMENT`)**.
- **BTC 4h Trend State:** `STRONG_DOWNTREND` (`n=118, PF=2.3831`), `TRANSITIONING` (`n=115, PF=1.2737`), `WEAK_DOWNTREND` (`n=61, PF=0.5779`), `WEAK_UPTREND` (`n=22, PF=0.3952`), `RANGING` (`n=18, PF=0.9279`), **`STRONG_UPTREND` (`n=0` — eliminated by `G_CROSS_MARKET_BTC`)**.
- **ADX Buckets:** `ADX >= 30` (`n=120, PF=1.9640, +0.4536R`), `ADX 20–30` (`n=126, PF=1.1564, +0.0874R`), `ADX < 20` (`n=88, PF=0.8746, -0.0754R` — reduced from `160` trades / `-0.1550R` in baseline).

**Assessment:** Existing `B + F + G` layers eliminated the worst structural traps (`BULLISH_STRUCTURE`, `1d RANGING`, `BTC STRONG_UPTREND`). Remaining weak pockets (`ADX < 20`, `BTC WEAK_UPTREND`) are NOT converted into new mandatory filters to avoid over-filtering.
