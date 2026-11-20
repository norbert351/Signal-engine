# Signal Risk & Advisory Exposure Validation Design (Stage 6)

**Date:** 2026-11-20  
**Module:** [risk.ts](file:///home/deploy/Signal-engine/packages/core/src/risk.ts)

---

## 1. Individual Signal Validation (`assessSignalRisk`)
- Computes **gross** and **costed** reward/risk (`feeBpsPerSide = 5`, `spreadBps = 2`, `slippageBps = 3`, `fundingBpsPer8h = 1`, `expectedHoldHours = 16`).
- Enforces `stopDistancePct <= policy.maximumStopDistancePct`, `targets.length <= policy.maxTargets`, `costedRewardRisk[0] >= policy.minimumRewardRisk * 0.85`, and blocks `STALE | INVALID | UNAVAILABLE` data quality.
- Emits separate `liquidityWarnings`, `volatilityWarnings`, `eventWarnings`, `crossMarketWarnings`, and `hypotheticalOverlapWarnings`.

## 2. Hypothetical Combined Exposure Separation
- Strictly sets `actualUserAccountExposureKnown: false`. Never inspects or manages a user's real account.
- Quality scores can never bypass mandatory risk rejection.
