# 03 — Market Regime Transition Intelligence

**Implementation:** [regime-transition.ts](file:///home/deploy/Signal-engine/packages/core/src/regime-transition.ts) (`regime-transition-v1`)  
**Engine Reused:** `detectMarketRegimeV2` (`regime-v2`) — zero duplicate regime engines.

---

## 1. Causal Transition Model
- Compares strictly closed causal snapshots `snapshot[t-3h] -> snapshot[t]` (`closeTime <= evaluationTimestamp`).
- Produces deterministic `transitionId` (`rtr_<sha256[:20]>`), `transitionLabel`, `severity` (`LOW | MODERATE | HIGH`), `previousStateDurationHours`, and `featureSnapshotHash`.

---

## 2. Observed Transition Attribution (`EXP-08-COMBINED`, `n = 118`)

| Transition Label | `n` | Win Rate | Net PF | Avg Net R | Note |
| --- | ---: | ---: | ---: | ---: | --- |
| `VOL_EXPANSION_TO_HIGH` | 65 | 44.62% | 0.9225 | -0.0443R | Largest group; CI95 `[-0.3573, +0.2926]` |
| `STEADY_STATE` | 20 | 45.00% | 0.7999 | -0.1119R | No regime change in prior 3h |
| `VOL_SPIKE_TO_EXTREME` | 6 | 33.33% | 0.6738 | -0.1525R | Small sample |
| `TREND_WEAK_DOWNTREND_TO_STRONG_DOWNTREND` | 6 | 83.33% | 327.84 | +1.2366R | Small sample (`n=6`) |
| `TREND_TRANSITIONING_TO_WEAK_DOWNTREND` | 5 | 100.00% | 999.00 | +1.2313R | Small sample (`n=5`) |
| `VOL_LOW_TO_NORMAL` | 5 | 20.00% | 0.3550 | -0.6115R | Small sample (`n=5`) |

**Interpretation:** Most `EXP-08` triggers (`65/118`) occur immediately upon `VOL_EXPANSION_TO_HIGH` (`PF 0.9225`). Small-sample transition buckets (`n <= 6`) are explicitly marked as descriptive only and not statistically reliable.
