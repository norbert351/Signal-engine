# 04. Cluster-Adjusted Statistical Validation

**Module:** `packages/core/src/trade-clustering-and-stats.ts`  
**Status:** Implemented & Tested  

## 1. Cluster Bootstrap & Effective Sample Size

- `computeClusterAdjustedStatistics(...)`:
  - Uses deterministic Mulberry32 PRNG (`seed = 42`, `bootstrapIterations = 1000`) to resample **clusters** with replacement while preserving within-cluster trade dependence.
  - Reuses `analyzeTradeDependence()` for effective sample size (`effectiveSampleSize`).
  - Returns `INSUFFICIENT_CLUSTERS` (`lowerBound: null, upperBound: null`) if fewer than `5` clusters exist.
- `evaluateClusterAdjustedRegimeStats(...)`:
  - Replaces normal-approximation regime CIs with cluster-adjusted bootstrap CIs and enforces `trades >= 15`, `clusterCount >= 5`, and `effectiveSampleSize >= 15` before marking a regime `SUPPORTED` / `NEUTRAL` / `UNSUPPORTED`.
