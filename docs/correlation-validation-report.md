# Correlation Validation Report (Stage 5)

**Date:** 2026-11-20  
**Module:** [cross-market.ts](file:///home/deploy/Signal-engine/packages/core/src/cross-market.ts) | **Tests:** [cross-market.spec.ts](file:///home/deploy/Signal-engine/packages/core/src/cross-market.spec.ts)

---

## 1. Verification Results
- **Exact Math Verified:** Unit tests verify `pearsonCorrelation = +1.0` on perfectly linear series and `spearmanCorrelation = -1.0` on perfectly monotonic inverse series.
- **Synchronization & Sample-Size Guard:** Verified that `analyzePairRelationship()` aligns strictly on matching `closeTime` and returns `INSUFFICIENT_SAMPLE` (`null` correlations) when synchronized observations `< minSampleSize` (`20`).
- **Advisory Separation:** Verified all exposure warnings carry `actualUserAccountExposureKnown === false`.
- **Limitation:** Forex/metals cross-market correlations require Twelve Data backfill in staging DB before live cross-asset evaluation.
