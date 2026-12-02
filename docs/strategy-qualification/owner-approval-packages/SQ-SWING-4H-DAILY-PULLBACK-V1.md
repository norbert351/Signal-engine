# Candidate Evidence Package: `SQ-SWING-4H-DAILY-PULLBACK-V1`

- **Recommendation:** **`CONTINUE RESEARCH`** (not yet `READY FOR OWNER REVIEW`)
- **Version / Config Hash:** `1.0.0` / `08d640e0e5f9a97d`
- **Archive Reference:** `snap-46d5ca6a3d242516` (19 symbols, `4h` + `1d`)
- **Sample Counts:** `1,802` raw / `485` capped / `123` OOS / `430` clusters / `nEff = 481.6`
- **Historical Performance (20 bps):** `trainValExp = +0.1098R`, `oosExp = +0.1131R`, `overallExp = +0.1106R`, `overallPf = 1.1681`, `oosPf = 1.1750`, `maxDd = 18.44%`
- **Cost Stress (Independent Re-run):** `20bps PF = 1.1629` (`18.44% DD`), `30bps PF = 1.1254` (`20.51% DD`), `40bps PF = 1.0894` (`22.59% DD`)
- **Cluster 95% CI:** `[+0.0321, +0.3420]`
- **Multiple-Testing p-Value:** `0.027153` vs `bonferroniAlpha = 0.00625` (`m = 8`) — **FAIL**
- **Walk-Forward & Cross-Symbol:** `1.0` (`4/4` folds), `13/19` symbols positive, `excl_BTCUSDT = +0.0857R`, positive in `2024/2025/2026`, `excl_top3_trades = +0.0928R` (`PF = 1.1397`), `prefixInvariance = PASS`
- **Regime & Direction Notes:** `SHORT` (`+0.1591R`) outperforms `LONG` (`+0.0535R`); `TREND_DOWN` (`+0.0113R`) is near breakeven.
- **Publication Template:** [SQ-SWING-4H-DAILY-PULLBACK-V1.template.json](../publication-configs/SQ-SWING-4H-DAILY-PULLBACK-V1.template.json) (`DISABLED`)
