# 11 — Sequential Statistical Validation Framework

**Implementation:** `computeSequentialConfidenceSequence()` in [forward-shadow-engine.ts](file:///home/deploy/Signal-engine/packages/core/src/forward-shadow-engine.ts)

---

## 1. Anytime-Valid Sequential Inference
To eliminate repeated-peeking false-positive inflation as forward trades arrive, we use a pre-registered **law-of-the-iterated-logarithm empirical confidence sequence** ($\alpha = 0.003333$) parameterized by dependence-adjusted `effectiveSampleSize` (`N_eff`):
$$\text{HW}_t = \sqrt{\frac{2 \hat{\sigma}^2 \left(\ln(2/\alpha) + \ln(1 + \ln N_{\text{eff}})\right)}{N_{\text{eff}}}}$$

## 2. Pre-Registered Review Checkpoints & Early Suspension Rules
- **Review Milestones (non-promoting):** `PRE_30_OPERATIONAL` -> `30` -> `50` -> `75` -> `100` -> `150` resolved trades.
- **Statistical Proof Requirement:** `resolvedTrades >= 30`, `N_eff >= 30`, and sequential `lowerBound > 0`.
- **Automatic Operational Suspension (`DEGRADED`):** Config hash mismatch, `>= 3` consecutive stale/invalid data cycles, duplicate signal detection, or reconciliation mismatch.
