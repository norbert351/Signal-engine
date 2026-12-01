# 06. Cluster and Statistical Validation Audit

**Modules:** `packages/core/src/trade-clustering-and-stats.ts`, `scripts/run_trade_evidence_programme.py`  
**Tests:** `packages/core/src/trade-evidence-completion.spec.ts`

## 1. Audit of `N / (1 + (avgClusterSize - 1) * ICC)`

- **Finding:** Under unequal cluster sizes (e.g., 1 large market-event cluster of 25 correlated trades + 9 small clusters of 1 trade), the equal-size formula understates variance inflation (`deff`), and negative estimated ICC could allow `nEff > rawN`.
- **Remediation Implemented:** Replaced with the bounded unequal-cluster Kish design effect:
  `deff = 1 + max(0, ((cv^2 + 1) * avgSize) - 1) * icc`, with `icc` clamped to `[0, 0.95]` and `nEff` strictly bounded to `[min(rawN, clusterCount), rawN]`.
- **Retained:** `equalSizeNEff` is reported alongside `effectiveSampleSize` (`UNEQUAL_CLUSTER_KISH_DEFF`), and `clusterCount < 5` returns `INSUFFICIENT_CLUSTERS` (`lowerBound: null, upperBound: null`).
