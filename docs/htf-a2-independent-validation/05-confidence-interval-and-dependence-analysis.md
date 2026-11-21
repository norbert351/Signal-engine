# 05 — Confidence Interval and Dependence Analysis

Analyzed via `analyzeTradeDependence` (`packages/core/src/dependence-analysis.ts`) on `BFG_SL_MIN15__R6` (`334` accepted trades):
- **Raw Trade Count:** `334`
- **Unique 4h Time Clusters:** `230` (mean cluster size `1.45`)
- **Effective Sample Size (`N_eff`):** `262` (inflation ratio `1.27x`)
- **Cluster-Adjusted Mean Net R:** `+0.1012R` (`rawMeanNetR = +0.1760R`, `SE = 0.0814R`)
- **Cluster-Adjusted 95% CI:** **`[-0.0583, +0.2607]`** (crosses zero)
- **Block Bootstrap 95% CI (`blockSize=5, resamples=500`):** **`[-0.0444, +0.4153]`** (crosses zero; `probabilityOfPositiveExpectancy = 93.6%`)
- **Multiple-Testing Significance (`statisticallySignificantAfterMultipleTesting`):**
  - At `experimentsTested = 1`: **`false`**
  - At `experimentsTested = 24` (Stage B grid): **`false`** (`bonferroniAlpha = 0.002083`)
  - At `experimentsTested = 46` (HTF + Stage A + Stage B): **`false`** (`bonferroniAlpha = 0.001087`)

**Conclusion:** While `93.6%` of block-bootstrap resamples are positive, neither the cluster-adjusted 95% CI nor the Bonferroni-corrected z-test excludes zero. Additional prospective OOS evidence is required.
