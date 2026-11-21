# 10 — Frozen Historical Benchmark vs Forward Comparison

**Current Forward Observations:** `0` (`EXP-08-FORWARD-SHADOW-V1` is in `READY` / not-started state; historical and forward datasets remain strictly separated).

---

## Frozen Benchmark Reference (`cost-v2-20bps`, `outcome-v3`)

| Metric | `MB-VOLATILITY-01` Baseline (`EXP-00`) | `EXP-08-COMBINED` Historical | `EXP-08-FORWARD-SHADOW-V1` (Forward) |
| --- | ---: | ---: | ---: |
| Accepted / Rejected | 183 / 128 | 118 / 193 | `0 / 0` (Not Started) |
| Net PF (Full / OOS70 / Untouched) | 1.1790 / 1.6581 / 1.2327 | 1.1701 / 1.6095 / 1.0226 | Pending forward collection |
| Avg Net R | +0.0894R | +0.0863R | Pending forward collection |
| Max Drawdown | 27.58% | 15.93% | Pending forward collection |
| `N_eff` / Clusters | 87 / 78 | 81 / 78 | `0 / 0` |
| Cluster 95% CI | [-0.1551, +0.3260] | [-0.1991, +0.3026] | Pending forward collection |
