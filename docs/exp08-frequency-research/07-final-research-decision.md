# 07 — Final Research Decision (`EXP-08` Frequency Analysis)

**Status:** **`CONTINUE_PROSPECTIVE_COLLECTION_UNCHANGED`**  
**Strategy Research Classification:** **`RESEARCH_CANDIDATE`** (`autoApproveAllowed = false`)

---

## 1. Key Conclusions

1. **Exact Baseline Reproduction:** Independent evaluation of the frozen `EXP-08` rules across `166,022` 1h symbol-bars reproduced the frozen manifest counts exactly (`312` raw setups, `311` resolved, `193` rejected by `max_per_cluster`, `118` accepted candidates).
2. **Corrected Opportunity Frequency:** The prior `0.0195` raw signals/hour estimate is **not reproducible** (it divided `312` by `16,016` multi-timeframe rows/symbol rather than the actual `8,759` 1h hours/symbol). The true 365-day rates are:
   - **Raw setups:** `0.035621/hour` (`5.98/week`, ~1 every `28.1` hours).
   - **Accepted candidates:** `0.013472/hour` (`2.26/week`, ~1 every `74.2` hours / `3.1` days).
3. **Why Current Prospective Sample Is Zero:** Observing `0` setups in the first `2` hourly cycles (`38` symbol-bars) is statistically expected (`P(N=0) ≈ 93.1%` at `0.0356/hr`), and setups arrive in volatility clusters (`6` to `39` raw setups/month).
4. **No Parameter Changes Warranted:** Modifying `extAtr`, `volZMin`, `trMult`, or `maxPerCluster` to artificially boost signal frequency would invalidate the frozen prospective test and introduce data-snooping bias.

---

## 2. Distinction Between Frequency, Profitability, and Qualification

- High or low opportunity frequency (`2.26` accepted candidates/week) **does not** establish strategy profitability or statistical significance.
- At `~2.26` accepted candidates/week, reaching the initial `30`-trade operational review milestone requires roughly `13` weeks (`~3` months) of prospective collection, subject to market volatility regimes.
- `EXP-08` remains `RESEARCH_CANDIDATE` (`autoApproveAllowed = false`, `tradingExecution = false`) pending prospective sample accumulation and sequential confidence evaluation.
