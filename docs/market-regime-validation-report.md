# Market Regime Validation Report (Stage 3)

**Date:** 2026-11-20  
**Module:** [market-regime.ts](file:///home/deploy/Signal-engine/packages/core/src/market-regime.ts) | **Tests:** [regime-mtf.spec.ts](file:///home/deploy/Signal-engine/packages/core/src/regime-mtf.spec.ts)

---

## 1. Validation Summary

- **Causal Integrity:** `detectMarketRegime()` operates strictly on closed candles (`c.complete === true`) using the fixed causal `analyzeMarketStructure()` (no future leakage).
- **Data-Quality Gate:** Verified that `STALE`, `INVALID`, `UNAVAILABLE`, or `< 60` closed bars deterministically return `UNCERTAIN` with `evidenceStrength = 0`.
- **Classification Coverage:** Unit tests verify deterministic separation of `TRENDING_BULLISH`, `TRENDING_BEARISH`, `RANGING`/`CONSOLIDATING`/`VOLATILITY_CONTRACTION`, and `UNCERTAIN` states.
- **Limitation:** Heuristic thresholds (`ADX >= 20`, `relativeAtr >= 1.35 / <= 0.75`) are deterministic rules, not calibrated probabilities; historical cross-symbol replay validation is executed in Stage 10.
