# WADE-SWEEP-BMS Corrected Sweep Final Report & Research Decision

**Date:** 2026-11-20  
**Branch:** `fix/backtesting-portfolio-integrity`  
**Research Job ID:** `wade-sweep-v2-corrected`  
**Configuration Hash:** `e4bb3eb79851ab494f84277580166d03861a44c7988df49579a6ecb6c5a13c45`  
**Engine:** `2.0.0-portfolio-integrity` | **Cost Model:** `costs-v1` | **Dataset:** `staging_candles_42465.json` (`42,465` candles, SHA-256 `f42b6b7339200ca1ca3dd6d165dc2c8354637ab4fd589da108f8cf706519a46c`)

---

## 1. Executive Research Decision

- **Promotion Decision:** **KEEP `WADE-SWEEP-BMS` DISABLED AND UNAPPROVED.** None of the seven variants (`BASE`, `H1`–`H6`) pass all mandatory promotion gates.
- **Safety State:** `tradingExecution=false`, all v1, event, and v2 strategies remain disabled and unapproved, and `TONUSDT` remains disabled and unavailable.

---

## 2. Classification of All Seven Experiments vs `EXP-WADE-V2-BASE`

| Experiment | Classification | Gate Status | Evidence Summary vs `BASE` (`sized_PF=1.0132`, `comp_ret=-1.31%`, `DD=29.82%`, `WF=2/4`) |
|---|---|---|---|
| `EXP-WADE-V2-BASE` | **Baseline** | `FAILED` | Marginal overall `sized_PF=1.0132` (`+2.14R`), negative `comp_ret=-1.31%`, `29.82%` DD, extreme long/short split (`0.551` vs `1.782`). |
| `EXP-WADE-V2-H1` (`VOLSIZE`) | **DEGRADED** | `FAILED` | Lower `sized_PF` (`1.0023`), lower `comp_ret` (`-3.09%`), `WF` dropped to `1/4`, `isolated_peak=True` (`1/5`). |
| `EXP-WADE-V2-H2` (`DDLIMIT`) | **DEGRADED** | `FAILED` | **Reduced risk but damaged expectancy:** DD cut to `20.20%` (still >20% gate), but `sized_PF` fell to `0.9483`, `comp_ret=-4.95%`, `WF=1/4`. |
| `EXP-WADE-V2-H3` (`HTFREGIME`) | **NO_SIGNIFICANT_IMPROVEMENT** *(unstable)* | `FAILED` | Improved OOS (`PF=2.4075`, `43t`) & overall `sized_PF` (`1.1469`), **but** DD remained `29.60%`, `0/5` train grid positive, `2/4` WF folds negative, `BNBUSDT`/`BTCUSDT` negative. |
| `EXP-WADE-V2-H4` (`ANTIOVERLAP`) | **DEGRADED / INSUFFICIENT_SAMPLE** | `FAILED` | Cut DD to `24.92%`, but `sized_PF=0.8790`, `comp_ret=-11.20%`, `OOS=24t` (`<30`), `WF=0/4`, `cross_symbol=1/4`. |
| `EXP-WADE-V2-H5` (`SESSION`) | **NO_SIGNIFICANT_IMPROVEMENT** *(fragile)* | `FAILED` | Improved `WF` (`3/4`) & `sized_PF` (`1.1152`), **but** DD `25.64%` (>20%), fails `conservative` costs (`0.9903`), `BNBUSDT`/`BTCUSDT` negative, 100% profit in `00–08 UTC`. |
| `EXP-WADE-V2-H6` (`STOPVOL`) | **NO_SIGNIFICANT_IMPROVEMENT** | `FAILED` | `sized_PF=1.0060`, `comp_ret=-1.56%`, `DD=29.04%`, `CumR=+0.70R` (vs `+2.14R`), `isolated_peak=True` (`1/5`). |

---

## 3. Direct Answers to Stage 7 Research Questions

1. **Which modifications genuinely improved results?** None achieved robust, gate-passing improvement. `H3` and `H5` improved headline `sized_PF` (`1.1469`, `1.1152`) and OOS (`2.4075`, `1.4450`), but both failed the `20%` max drawdown gate and failed cross-symbol / cost / chronological stability checks.
2. **Which modifications reduced risk but damaged expectancy?** `H2` (`DDLIMIT`, DD `20.20%`, `sized_PF=0.9483`) and `H4` (`ANTIOVERLAP`, DD `24.92%`, `sized_PF=0.8790`).
3. **Which modifications improved OOS performance?** `H3` (`PF=2.4075`), `H5` (`PF=1.4450`), and `H1` (`PF=1.4213`) vs `BASE` (`PF=1.1846`), though on small OOS samples (`43–52` trades).
4. **Which modifications are unstable?** `H3` (`0/5` positive train grid, `Fold 1 PF=0.4378` vs `Fold 4 PF=2.4075`), `H1` (`1/5` train grid, `WF=1/4`), and `H6` (`1/5` train grid).
5. **Which results are too small or inconsistent to trust?** `H4` OOS (`24` trades `< 30`), `H3` OOS per-symbol (`10–11` trades/symbol), and all `trending_bull`/`trending_bear` regime slices (`1–8` trades).
6. **Does `WADE-SWEEP-BMS` deserve another research iteration?** **Not in its current form.** Across all 7 variants, `long` trades lose `-19%` to `-41%` (`PF 0.49–0.80`), `1h` loses in `6/7` variants, `BNBUSDT`/`BTCUSDT` lose in `7/7` variants, and `conservative` costs erase edge in `6/7` variants. Any future work would require a fundamentally different hypothesis (e.g., investigating why FX-originated liquidity sweeps fail on BTC/BNB and on long setups) and explicit user authorization before starting any new experiment.

---

## 4. Supporting Detailed Reports

- [wade-corrected-seven-experiment-comparison.md](file:///home/deploy/Signal-engine/docs/wade-corrected-seven-experiment-comparison.md)
- [wade-position-sizing-and-portfolio-risk-analysis.md](file:///home/deploy/Signal-engine/docs/wade-position-sizing-and-portfolio-risk-analysis.md)
- [wade-out-of-sample-and-walk-forward-analysis.md](file:///home/deploy/Signal-engine/docs/wade-out-of-sample-and-walk-forward-analysis.md)
- [wade-symbol-timeframe-regime-analysis.md](file:///home/deploy/Signal-engine/docs/wade-symbol-timeframe-regime-analysis.md)
- [wade-research-promotion-assessment.md](file:///home/deploy/Signal-engine/docs/wade-research-promotion-assessment.md)
