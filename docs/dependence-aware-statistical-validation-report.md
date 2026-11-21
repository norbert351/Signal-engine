# Dependence-Aware Statistical Validation Report (Stage 4)

**Date:** 2026-11-20  
**Module:** [dependence-analysis.ts](file:///home/deploy/Signal-engine/packages/core/src/dependence-analysis.ts) (`analyzeTradeDependence`)  
**Dataset:** `extended_crypto_19_dataset_v2.json` (`304,304` candles, `20 bps`)  
**Multiple Testing Control:** Bonferroni `alpha = 0.05 / 5 = 0.01`

---

## 1. Effective Sample Size (`N_eff`) & Dependence-Aware CIs (`20 bps`)

| Candidate | Raw Trades (`N`) | Clusters (`4h`) | Effective Sample (`N_eff`) | Inflation Ratio | Cluster 95% CI | Block Boot 95% CI | P(Mean > 0) | Sig After Bonferroni? |
|---|---:|---:|---:|---:|---|---|---:|---|
| `EMA-1H-BASE-365D` | `2,654` | `1,168` | `1,281` | `2.07x` | `[-0.1202, +0.0178]` | `[-0.1259, +0.0245]` | `0.096` | **No** |
| `EMA-1H-SHORT-365D` | `1,605` | `720` | `771` | `2.08x` | `[-0.0623, +0.1192]` | `[-0.0644, +0.1628]` | `0.796` | **No** |
| `EMA-1H-LOWVOL-365D` | `903` | `520` | `542` | `1.67x` | `[-0.1691, +0.0552]` | `[-0.1562, +0.0940]` | `0.320` | **No** |
| `HYP-EMA-1H-SHORT-LOWVOL-365D` | `526` | `—` | `308` | `1.71x` | `[-0.1265, +0.1738]` | `[-0.0670, +0.2467]` | `0.860` | **No** |
| `EMA-4H-BASE-365D` | `275` | `211` | `216` | `1.27x` | `[-0.5339, -0.2528]` | `[-0.5670, -0.1766]` | `0.000` | **No** |
| `RBR-ALL-365D` | `370` | `223` | `232` | `1.59x` | `[-0.2720, +0.0912]` | `[-0.2870, +0.1144]` | `0.188` | **No** |

**Conclusion:** Cross-symbol crypto correlation inflates raw trade counts by `1.27x–2.08x`. Once cluster dependence is accounted for, **zero** candidates achieve statistically significant positive expectancy after Bonferroni correction (`clusterCi95` spans zero for all positive-PF candidates).
