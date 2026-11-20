# Trade Excursion (MAE/MFE) & Entry Quality Analysis (Stage 4)

**Date:** 2026-11-20  
**Module:** [trade-outcome.ts](file:///home/deploy/Signal-engine/packages/core/src/trade-outcome.ts) (`TradeExcursionMetrics`)  
**Cost Model:** `cost-v2-20bps` (`81,719`-candle `full_crypto_19_dataset.json`)

---

## 1. Six-Strategy MAE / MFE Summary (`20 bps`)

| Strategy | Completed | Avg MAE (R) | Avg MFE (R) | Avg Uncaptured Favorable (R) | Avg Hold (h) | Losers | Losers w/ MFE >= 1R | Immediate Adverse Move % |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| `ema-trend-pullback` | `773` | `0.9507` | `1.2408` | `1.2577` | `43.04` | `478` | `89` (`18.62%`) | `98.71%` |
| `range-breakout-retest` | `89` | `1.0484` | `1.5761` | `1.4949` | `19.45` | `58` | `14` (`24.14%`) | `100.00%` |
| `market-structure-continuation` | `652` | `0.9495` | `1.1517` | `1.2177` | `41.88` | `395` | `72` (`18.23%`) | `98.93%` |
| `support-resistance-rejection` | `688` | `1.1865` | `1.2011` | `1.4556` | `30.80` | `500` | `110` (`22.00%`) | `98.40%` |
| `trend-reversal-momentum` | `533` | `0.9996` | `1.0982` | `1.1861` | `35.50` | `351` | `53` (`15.10%`) | `98.31%` |
| `volatility-expansion-breakout` | `30` | `0.9380` | `1.3789` | `1.1792` | `32.23` | `16` | `2` (`12.50%`) | `100.00%` |

---

## 2. Diagnostic Findings

1. **Immediate Adverse Excursion (`98.3%–100%`):** Because entries occur at candle close (`last.close`), nearly every trade experiences at least some adverse tick during subsequent bars.
2. **Targets Too Far vs Average MFE:** Across the 4 large-sample strategies, `avgMfeR` is `1.098R–1.241R`, while all 6 strategies require `TP1 = 2.0R` and `TP2 = 3.0R` (`50%/50%`). Consequently:
   - `18.62%` of `ema-trend-pullback` losers (`89/478`) and `24.14%` of `range-breakout-retest` losers (`14/58`) reached `>= 1.0R` favorable excursion before reversing to stop out.
   - `209` of `773` `ema-trend-pullback` trades (`27.0%`) expired at `48h/96h` without reaching `TP2` or `SL`.
3. **Stop Distance:** `avgMaeR` is `0.938R–1.187R` (above `1.0R` on `range-breakout-retest` and `support-resistance-rejection` due to gap-through-stop fills). Wider stops alone do not fix negative-expectancy entries.
