# Ichimoku Cloud Evidence Study (`OSS-SWING-1D-ICHIMOKU-CLOUD-V1`)

**Date (UTC):** `2026-12-04`
**Parent Strategy:** `OSS-SWING-1D-ICHIMOKU-CLOUD-V1` (`INSUFFICIENT_EVIDENCE`, causal 26-bar displaced Kumo cloud, zero Chikou look-ahead)

---

## 1. Controlled Evaluation (`m = 2` Family)

| Variant ID | Hash | Hypothesis | Cap / OOS | Exp20 / OOS PF | DD20 | Cluster CI95 | Top Symbol Share | Outcome |
|---|---|---|---:|---|---|---|---|---|
| `OSS-SWING-1D-ICHIMOKU-CLOUD-V1` | `c2699deb390831fc` | Baseline causal Ichimoku | `97 / 27` | `+0.0388R` / `1.743` | `14.05%` | `[-0.1852, +0.3669]` | `ARBUSDT 240.91%` (`LOSO=-0.0589R`, `bestTrade=65.78%`) | `INSUFFICIENT_EVIDENCE` |
| `IMP-SWING-1D-ICHIMOKU-V1` | `26d41a6a79cf21c9` | Add `ADX >= 18` trend filter | `85 / 23` | `+0.1122R` / `1.014` | `10.29%` | `[-0.1843, +0.4976]` | `ARBUSDT 91.65%` (`LOSO=+0.0100R`) | `INSUFFICIENT_EVIDENCE` |

---

## 2. Findings

- Both baseline and `ADX>=18` remain below `100` total / `30` OOS trades, exhibit extreme `ARBUSDT` concentration (`240.91%` and `91.65%` of total net R), and have `prefixInvarianceExactMatch = true`.
- `OSS-SWING-1D-ICHIMOKU-CLOUD-V1` remains `INSUFFICIENT_EVIDENCE` with zero prospective backfill.
