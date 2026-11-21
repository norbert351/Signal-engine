# EMA 1h SHORT Robustness Report (Stage 5)

**Date:** 2026-11-20  
**Candidate:** `EMA-1H-SHORT-365D` (`1,605` raw trades, `N_eff = 771`, `13/19` profitable symbols)  
**Dataset:** `extended_crypto_19_dataset_v2.json` (`365` days)

---

## 1. Performance & Cost Sensitivity (`365` Days)

| Cost Model | Trades | PF | Avg Net R | Comp Return | Max DD |
|---|---:|---:|---:|---:|---:|
| `cost-v1-10bps` | `1,605` | `1.1419` | `+0.0766R` | — | `69.36%` |
| `cost-v2-20bps` | `1,605` | `1.0913` | `+0.0508R` | — | `71.94%` |
| `cost-v3-30bps` | `1,605` | `1.0323` | `+0.0186R` | — | `76.04%` |
| `cost-v4-50bps` | `1,605` | `0.9154` | `-0.0522R` | — | `87.39%` |

## 2. Chronological & Walk-Forward Stability

- **Rolling Walk-Forward (`90d/30d/30d`):** Only `28.57%` (`2/7`) of folds are positive (`medianTestPf = 0.7512`, `worstTestPf = 0.4914`).
- **Monthly Instability:** Strong in bearish months (`2025-11 PF 2.19`, `2026-01 PF 1.97`, `2026-06 PF 1.38`, `2026-10 PF 1.30`, `2026-11 PF 2.20`), but collapses in `2025-12` (`PF 0.49`), `2026-03` (`PF 0.55`), `2026-04` (`PF 0.28`), `2026-07` (`PF 0.81`), `2026-08` (`PF 0.64`), `2026-09` (`PF 0.37`).
- **Conclusion:** The `62`-day `PF 1.5928` (`21.37%` DD) does **not** hold across 365 days (`PF 1.0913`, `Max DD 71.94%`, `WF 28.57%`).
