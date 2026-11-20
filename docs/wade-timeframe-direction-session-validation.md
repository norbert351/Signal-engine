# WADE-SWEEP-BMS Timeframe, Direction, and Session Validation

**Date:** 2026-11-20  
**Branch:** `research/wade-conditional-edge-validation`  
**Engine:** `2.0.0-portfolio-integrity` | **Cost Model:** `costs-v1` (`base`)  
**Dataset:** `staging_candles_42465.json` (SHA-256 `f42b6b7339200ca1ca3dd6d165dc2c8354637ab4fd589da108f8cf706519a46c`)

---

## 1. Objective

Determine whether the apparent conditional advantages of `WADE-SWEEP-BMS` (`H5`) across **timeframe (`4h`)**, **direction (`short`)**, and **trading session (`00–08 UTC` Asia)** are reproducible out-of-sample, across symbols, and across chronological walk-forward folds—or whether they are artifacts of regime/period concentration and small samples.

---

## 2. Timeframe Validation (`4h`-Only: `EXP-WADE-COND-A`)

In `H5`, the `4h` subgroup showed `33` trades, `sized_PF = 1.8446`, `comp_ret = +14.46%`, `DD = 5.82%`. Testing `4h`-only filtering (`EXP-WADE-COND-A`) independently on the full dataset reveals:

- **Sample Size Failure:** Only `36` trades total (`n_eff = 12.57`) and `14` OOS trades (`< 100` and `< 30` gates).
- **OOS Reversal:** While `Train` (`18` trades) achieved `PF = 3.3265` (`+15.28%`), `Validation` (`14` trades) collapsed to `PF = 0.2775` (`-8.56%`) and `OOS` (`14` trades) reversed to `PF = 0.5462` (`-4.85%`, `WR = 21.43%`).
- **Symbol Concentration:** `SOLUSDT` (`7` trades, `PF = 12.6984`) and `ETHUSDT` (`8` trades, `PF = 1.1169`) were positive, while `BNBUSDT` (`13` trades, `PF = 0.8415`) and `BTCUSDT` (`8` trades, `PF = 0.9430`) lost money.
- **Verdict:** **Not reproducible (`INSUFFICIENT_SAMPLE`).** The `4h` advantage is concentrated in early-2026 `Train` data and `SOLUSDT`, and fails in both `Validation` and `OOS`.

---

## 3. Direction Validation (`Short`-Only: `EXP-WADE-COND-B`)

In `H5`, `short` trades showed `100` trades, `sized_PF = 1.6930`, `comp_ret = +41.28%`, `OOS PF = 5.3856`. Testing `short`-only filtering (`EXP-WADE-COND-B`) independently reveals:

- **Headline & Cross-Symbol Strength:** `195` trades (`n_eff = 53.71`), `sized_PF = 1.3237`, `comp_ret = +35.30%`, `OOS` (`42` trades) `PF = 2.9145` (`+36.19%`), `4/4` symbols positive (`BNBUSDT 1.2207`, `BTCUSDT 1.2662`, `ETHUSDT 1.2331`, `SOLUSDT 1.5876`), and survives `conservative` costs (`PF = 1.2219`).
- **Why It Is Not a Reproducible Edge:**
  1. **Chronological Regime Inversion:** `Train` (`124` trades) is **net negative** (`PF = 0.8702`, `-12.87%`), and `Walk-Forward` passes only `2/4` folds (`Fold 1 PF = 0.5355`, `Fold 2 PF = 0.9831`, `Fold 3 PF = 1.6753`, `Fold 4 PF = 2.9145`). The edge is concentrated in the second half of 2026 (`Val` + `OOS`).
  2. **Drawdown Gate Failure:** `max_dd = 26.17%` (`> 20%` gate), worse than `H5` (`25.64%`), with `16` consecutive losses and `3,794` hours in drawdown.
  3. **Parameter Instability:** `0/5` parameter neighbors are positive on `Train`.
  4. **Uncertainty Interval:** Overall `net_pnl` 95% bootstrap CI `[-0.000200, +0.004276]` still includes zero.
- **Verdict:** **Regime-dependent (`NO_SIGNIFICANT_IMPROVEMENT` vs `H5`).** Short-only outperforms long-only because 2026 H2 favoured shorts, not because of a stationary edge across all regimes.

---

## 4. Session Validation (`Asia 00–08 UTC`-Only: `EXP-WADE-COND-C`)

In `H5`, `00–08 UTC` showed `106` trades, `sized_PF = 1.3331`, `comp_ret = +21.43%`, `DD = 9.79%`. Testing `00–08 UTC`-only filtering (`EXP-WADE-COND-C`) independently reveals:

- **Expectancy Collapse:** `168` trades (`n_eff = 48.98`), `sized_PF = 0.9999`, `sized_net_exp = -0.000001`, `comp_ret = -3.61%`, `max_dd = 24.35%`.
- **Why `COND-C` Differs from `H5`'s Asia Slice:** In `H5`, `17–24 UTC` trades were also active, altering portfolio overlap/blocking and equity state. Standalone `00–08 UTC` loses money in `Validation` (`PF = 0.3597`, `-19.91%`), fails `conservative` costs (`PF = 0.8778`), and has `95%` bootstrap CI `[-0.002382, +0.002365]` centered at zero.
- **Verdict:** **Degraded (`DEGRADED` vs `H5`).**

---

## 5. Combined Filters (`COND-D` & `COND-E`)

- **`EXP-WADE-COND-D` (`4h` + `Short`):** `36` trades (`10` OOS), `sized_PF = 0.8336`, `comp_ret = -4.38%`, `WF = 1/4`, `0/5` train grid positive -> **`INSUFFICIENT_SAMPLE`** (and negative overall).
- **`EXP-WADE-COND-E` (`4h` + `Short` + `Asia`):** `23` trades (`6` OOS), `sized_PF = 0.8974`, `comp_ret = -1.93%`, `WF = 1/4`, `0/5` train grid positive -> **`INSUFFICIENT_SAMPLE`** (and negative overall).

---

## 6. Synthesis

None of the three apparent conditional advantages (`4h`, `short`, `Asia`) or their combinations produce a stationary, gate-passing edge. `4h` reverses OOS, `Asia` collapses to breakeven/negative standalone, `short`-only loses in `Train` (`124` trades, `PF=0.8702`) and fails the `20%` DD gate (`26.17%`), and combined filters collapse into `23–36` trade samples.
