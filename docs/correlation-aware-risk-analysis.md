# Correlation-Aware Risk Analysis (Stage 7)

**Date:** 2026-11-20  
**Module:** [correlated-events.ts](file:///home/deploy/Signal-engine/packages/core/src/correlated-events.ts), [portfolio-accounting.ts](file:///home/deploy/Signal-engine/packages/core/src/portfolio-accounting.ts)  
**Safety Flag:** `actualUserAccountExposureKnown=false`  
**Subject:** `ema-trend-pullback` (`773` signals, `357` market event clusters detected across `81,719` candles)

---

## 1. Hypothetical Portfolio Correlation Scenarios (`20 bps`)

| Scenario | Accepted | Rejected | PF | Avg Net R | Comp Return | Max DD |
|---|---:|---:|---:|---:|---:|---:|
| `equal_risk_unlimited` | `773` | `0` | `0.8806` | `-0.0702R` | `-45.35%` | `75.41%` |
| `one_per_symbol` | `575` | `198` | `1.0004` | `+0.0002R` | `-4.59%` | `56.52%` |
| `max_per_cluster_2` | `497` | `276` | `0.8659` | `-0.0825R` | `-36.40%` | `66.35%` |
| `max_same_direction_3` | `224` | `549` | `0.8333` | `-0.1080R` | `-23.05%` | `33.03%` |
| `cap5_cluster2` | `293` | `480` | `0.7847` | `-0.1375R` | `-34.78%` | `49.06%` |

---

## 2. Diagnostic Conclusions

1. **Same-Symbol Overlap vs Cross-Symbol Clustering:** `one_per_symbol` removes `198` overlapping same-symbol trades and lifts PF from `0.8806` to `1.0004` (`DD 75.41% -> 56.52%`).
2. **Arbitrary Cluster/Direction Caps Alone Do Not Fix Expectancy:** `max_same_direction_3` cuts Max DD to `33.03%` by shrinking exposure, but drops PF to `0.8333`. Correlated exposure amplifies drawdown (`42` max concurrent positions in `unlimited`), so portfolio risk caps are necessary for drawdown control (`actualUserAccountExposureKnown=false`), but cannot rescue a negative-expectancy signal stream.
