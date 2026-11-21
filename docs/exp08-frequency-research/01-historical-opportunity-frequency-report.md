# 01 — Historical Opportunity Frequency Report (`EXP-08`)

**Experiment:** `EXP-08-FORWARD-SHADOW-V1`  
**Frozen Config Hash:** `b62f70677f206c08`  
**Dataset:** `extended_crypto_19_dataset_v2.json` (SHA-256 `b1aaea032388c82baafb9759247f5e42e878f4be77cbdcbd0b6f1127931459c6`)  
**Evaluation Window:** `2025-11-20T23:00:00.000Z` to `2026-11-20T21:59:59.999Z` (`8,759` hours = `364.96` days = `52.14` weeks)

---

## 1. Executive Summary

- Across `166,022` evaluated 1h symbol-bars (`19` active Binance USD-M instruments × `8,738` post-warmup bars each), the frozen `EXP-08` detector generated **`312` raw qualifying setups** and **`118` accepted hypothetical candidates** after cluster-risk gating (`maxPerCluster = 2`, `clusterRiskBudgetR = 1.5`).
- **True Historical Opportunity Frequency:**
  - **Raw qualifying setups:** **`0.035621` signals/hour** (**`5.9839` signals/week** across 19 symbols; mean **`28.07` hours** between raw signals).
  - **Accepted candidates:** **`0.013472` candidates/hour** (**`2.2631` candidates/week** across 19 symbols; mean **`74.23` hours** / ~`3.09` days between accepted candidates).
- **Important Note:** Opportunity frequency measures **event occurrence rate only**; it does **not** imply strategy profitability or statistical qualification.

---

## 2. Audit of the Previously Reported `0.0195` Raw Signals/Hour Estimate

- **Reproducible?** **No (`false`).**
- **Root Cause of Discrepancy:** The prior `0.0195` estimate divided `312` raw signals by `16,016` (`304,304 / 19`), mistakenly treating `totalCandles = 304,304` in [exp08-baseline-manifest.json](file:///home/deploy/Signal-engine/artifacts/volatility-forward-shadow/exp08-baseline-manifest.json#L12) as 1h bars per symbol. In reality, `304,304` rows in `extended_crypto_19_dataset_v2.json` span multiple timeframes (`1h`, `15m`, etc.), while the actual `1h` coverage is **`8,759` hours (`364.96` days)** per symbol.
- **Corrected Rate:** `312 / 8,759 = 0.035621` raw signals/hour (`1.83×` higher than `0.0195`).

---

## 3. Comparison with Current Prospective Observation Period

- **Prospective Period (`EXP-08-FORWARD-SHADOW-V1`):** Started `2026-11-21T08:09:40.278Z`; `2` completed hourly cycles (`09:02Z`, `10:02Z` = `38` symbol-bars, `0` raw signals, `0` accepted candidates).
- **Last 160 Live Hours (Diagnostic Check):** `0` raw setups across all 19 symbols.
- **Statistical Consistency:** Under a Poisson rate of `0.035621` raw signals/hour (and noting that `77.6%` of raw signals occur in `BTC_LED` market-wide shocks rather than independent hourly arrivals), observing `0` signals in `2` hours has `P(N=0) ≈ 93.1%`. Even `0` signals over `160` quiet/low-shock hours is consistent with clustered shock arrivals (e.g., `2026-09` had only `6` raw signals across the entire month).

---

## 4. Sample Size & Data Limitations

- **Sample Size:** `312` raw setups (`118` accepted; `78` dependence clusters; `N_eff = 81` in the frozen manifest) over `364.96` days.
- **Limitations:**
  1. Single 1-year historical window (`2025-11-20` to `2026-11-20`); tail-shock frequency varies substantially by macro volatility regime (`6` to `39` raw signals/month).
  2. `TONUSDT` is excluded per frozen policy.
  3. Frozen `EXP-08` is `LONG` only; no `SHORT` setups are generated or evaluated.
