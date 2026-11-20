# Signal Ranking Validation Report (Stage 7)

**Date:** 2026-11-20  
**Module:** [signal-ranking.ts](file:///home/deploy/Signal-engine/packages/core/src/signal-ranking.ts) | **Tests:** [signal-pipeline.spec.ts](file:///home/deploy/Signal-engine/packages/core/src/signal-pipeline.spec.ts)

---

## 1. Ranking Governance & Verification
- `rankSignals()` partitions candidates into eligible (`eligible && riskValid && dataQualityState not STALE/INVALID/UNAVAILABLE`) vs rejected (`rank = null`, `rejectedFromRanking = true`).
- Eligible signals are ordered by `(strategyApproved DESC, qualityScore DESC, costedRewardRisk DESC)`.
- Unit tests confirm a signal with `qualityScore = 99` and `riskValid = false` is **rejected** (`rank = null`) and cannot outrank a valid signal (`qualityScore = 78`).
