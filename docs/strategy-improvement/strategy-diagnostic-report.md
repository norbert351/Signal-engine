# Signal Engine — Strategy Diagnostic Report

**Date (UTC):** `2026-12-04`
**Runner:** `scripts/run_strategy_improvement_research.py` (`research/strategy_improvement/improvement_results.json`)
**Evaluated:** `4` parent baselines + `11` controlled improvement variants (`15` total, all `prefixInvarianceExactMatch = true`, `0` auto-approved).

---

## 1. Why Existing Strongest Candidates Fail Authoritative Qualification

| Candidate | Registry Status | Cap / OOS | Exp20 / OOS PF20 | DD20 / DD30 | Cluster 95% CI | Bonf. p-Value | Primary Failure Mechanism |
|---|---|---:|---|---|---|---|---|
| `SQ-SWING-4H-DAILY-PULLBACK-V1` | `RESEARCH_RETAINED` | `487 / 125` | `+0.1101R` / `1.170` | `18.44%` / `20.51%` | `[+0.0298, +0.3419]` | `0.135605` (`p=0.027121`) | Fails multiple-testing (`bonferroniSignificant`); `30bps DD = 20.51% > 20%`; `TREND_DOWN` near breakeven (`+0.0170R`); `maxLosingStreak = 12`, `worst10 = -10.4714R` |
| `NX-SWING-1D-DONCHIAN-TREND-V1` (`EXP-10`) | `SHADOW_ONLY` | `107 / 30` | `+0.0802R` / `1.944` | `14.79%` / `15.37%` | `[-0.2396, +0.3514]` | `1.0` (`p=0.802456`) | Symbol concentration (`UNIUSDT = 71.7%` on current window; `TRXUSDT = 38.44%` on `snap-46d5ca6a3d242516`), `excl_2026 = -0.1489R`, CI crosses zero |
| `SQ-INTRA-1H-VOL-EXP-V1` | `RESEARCH_RETAINED` | `105 / 32` | `+0.1384R` / `0.557` | `13.44%` / `14.89%` | `[-0.1758, +0.4976]` | `1.0` (`p=0.39958`) | Severe OOS collapse (`oosPF = 0.557 < 1.15`); `excl_2024 = -0.0469R` (edge concentrated in 2024); `ARBUSDT = 50.63%` |
| `OSS-SWING-1D-ICHIMOKU-CLOUD-V1` | `INSUFFICIENT_EVIDENCE` | `97 / 27` | `+0.0388R` / `1.743` | `14.05%` / `14.44%` | `[-0.1852, +0.3669]` | `1.0` (`p=0.612974`) | `totalTrades < 100`, `oosTrades < 30`, `WF = 0.25`, `6/19` symbols positive, `ARBUSDT = 240.91%`, `bestTrade = 65.78%` |
| `NX-SWING-1D-PULLBACK-SWING-V1` | `RESEARCH_RETAINED` | `99 / 28` | `+0.1720R` / `1.074` | `8.27%` / — | `[-0.0922, +0.4536]` | `0.2312` unadj. | Insufficient sample (`99/28`), weak OOS PF (`1.074 < 1.15`), CI crosses zero |

---

## 2. Portfolio-Wide Diagnostic Takeaways

1. **No Hidden Qualification:** Under the 11 quantitative gates evaluated by `scripts/run_strategy_improvement_research.py` (using `rb.cluster_dependence_and_ci` with `random.Random(42)`, 400 iterations; any passing candidate would additionally require `overallPf30>=1.0`, `trainValExp>0`, `parameterStable`, and canonical `PCG32-XSH-RR` 2,000-iteration reproduction), **0 of 15** evaluated configurations pass.
2. **Causal Integrity:** All 15 configurations passed `prefixInvarianceExactMatch = true` on `BTCUSDT` 70% truncation.
3. **Direction & Cost Sensitivity:** Across both `4h` pullback and `1h` volatility expansion, `SHORT` signals materially outperform `LONG` signals, and `30 bps` cost stress pushes `SQ-SWING-4H-DAILY-PULLBACK-V1` drawdown to `20.51%` (above the `20%` gate).
