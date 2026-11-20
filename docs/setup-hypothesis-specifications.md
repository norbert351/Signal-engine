# Setup Hypothesis Specifications (Stage 4)

**Date:** 2026-11-20  
**Module:** [setup-detector.ts](file:///home/deploy/Signal-engine/packages/core/src/setup-detector.ts)

| Setup Family | Required Conditions | Trigger | Invalidation | Max Age |
|---|---|---|---|---|
| `TREND_CONTINUATION` | `htfTrend !== "range"` + closed bars >= 60 | Pullback to EMA20 & directional reclaim close | Close beyond `entry +/- 1.5*ATR` | 6 bars |
| `BREAKOUT_RETEST` | `htfTrend !== "range"` + prior range | Breakout bar + retest hold within `0.25*ATR` | Close back inside broken range | 6 bars |
| `SR_REJECTION` | `htfTrend !== "range"` + confirmed S/R cluster | Touch within `0.5*ATR` + rejection close | Close `0.25*ATR` beyond S/R level | 6 bars |
| `MARKET_STRUCTURE_CONTINUATION` | Recent `BOS_UP`/`BOS_DOWN` (`<= 6` bars) | Closed-bar continuation | Close beyond `protectedLow`/`protectedHigh` | 6 bars |
| `REVERSAL` | Recent `CHOCH_UP`/`CHOCH_DOWN` (`<= 6` bars) | Structural shift close | Close beyond opposing swing extreme | 6 bars |
| `VOLATILITY_EXPANSION` | `htfTrend !== "range"` + `relVol >= 1.2` | Close outside Bollinger(20, 2) | Close beyond `entry +/- 1.5*ATR` | 6 bars |
