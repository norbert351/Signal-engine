# EMA 1h LOW Volatility Robustness Report (Stage 6)

**Date:** 2026-11-20  
**Candidate:** `EMA-1H-LOWVOL-365D` (`903` raw trades, `N_eff = 542`, `6/19` profitable symbols)  
**Definition:** Causal `detectMarketRegimeV2()` `volatilityState` in `{"LOW", "VERY_LOW"}` at entry timestamp.

---

## 1. 365-Day Performance & Cost Sensitivity

| Cost Model | Trades | PF | Avg Net R | Max DD |
|---|---:|---:|---:|---:|
| `cost-v1-10bps` | `903` | `1.0136` | `+0.0082R` | `51.80%` |
| `cost-v2-20bps` | `903` | `0.9531` | `-0.0293R` | `60.97%` |
| `cost-v3-30bps` | `903` | `0.8948` | `-0.0684R` | `70.51%` |
| `cost-v4-50bps` | `903` | `0.7887` | `-0.1479R` | `84.32%` |

## 2. Verdict

The `62`-day `LOW` volatility result (`152` trades, `PF 1.6771`, `DD 8.37%`) **completely fails to generalize** over 365 days (`PF 0.9531` at `20 bps`, `Max DD 60.97%`, `WF90 positive = 28.57%`, `6/19` profitable symbols, `clusterCi95 [-0.1691, +0.0552]`). Status: **`FAILED`**.
