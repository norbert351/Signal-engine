# Donchian Trend Research Study (`NX-SWING-1D-DONCHIAN-TREND-V1` / `EXP-10`)

**Date (UTC):** `2026-12-04`
**Protected Parent:** `NX-SWING-1D-DONCHIAN-TREND-V1` (`6c454019d7daddf2`, `EXP-10`, `SHADOW_ONLY`, untouched)

---

## 1. Controlled Variants Tested (`m = 4` Family)

| Variant ID | Hash | Hypothesis | Cap / OOS | Exp20 / OOS PF | DD20 / DD30 | Cluster CI95 | Top Symbol Share | Bonf. p |
|---|---|---|---:|---|---|---|---|---|
| `NX-SWING-1D-DONCHIAN-TREND-V1` | `14953683d7c610b2` | Baseline (`don20`, `2.0 ATR`, `RR=3.0`) | `107 / 30` | `+0.0802R` / `1.944` | `14.79%` / `15.37%` | `[-0.2396, +0.3514]` | `UNIUSDT 71.7%` | `1.0` |
| `IMP-SWING-1D-DONCHIAN-V1` | `6e80a3269749f777` | `don20` + `ADX>=20` + `relATR>=1.0` | `77 / 21` | `+0.2941R` / `2.219` | `8.92%` / `9.00%` | `[-0.2129, +0.6399]` | `ETHUSDT 36.23%` (`LOSO=+0.2063R`) | `1.0` |
| `IMP-SWING-1D-DONCHIAN-V2` | `ecbb65082df4a0e0` | `don15` faster breakout | `117 / 35` | `+0.1147R` / `1.517` | `9.46%` / `9.73%` | `[-0.1442, +0.4378]` | `TRXUSDT 61.85%` (`LOSO=+0.0507R`) | `1.0` |
| `IMP-SWING-1D-DONCHIAN-V3` | `970f4f899f51d253` | `don20` + `vol >= 1.2x SMA20` | `96 / 27` | `+0.1617R` / `1.897` | `9.37%` / `9.50%` | `[-0.1282, +0.6201]` | `TRXUSDT 47.85%` (`LOSO=+0.0964R`) | `1.0` |

---

## 2. Findings

1. **Sample Size vs Quality Trade-Off:** `IMP-SWING-1D-DONCHIAN-V1` (`ADX>=20` + `relATR>=1.0`) improved expectancy (`+0.2941R`), OOS PF (`2.219`), drawdown (`8.92%`), and `LOSO` (`+0.2063R`), **but** reduced sample size below `100` / `30` (`77 / 21`).
2. **Concentration Remains Unresolved:** Across all variants, `clusterCi95` crosses zero and `bonferroniPValue = 1.0`.
3. **Conclusion:** Keep `EXP-10` untouched in prospective shadow observation (after owner-authorized `chmod +x` on `run_exp10_forward_shadow_cron.sh`); do not promote any Donchian variant.
