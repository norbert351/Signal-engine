# WADE-SWEEP-BMS Conditional Edge & Market-Regime Validation Final Report

**Date:** 2026-11-20  
**Branch:** `research/wade-conditional-edge-validation`  
**Research Job ID:** `wade-cond-val-v1`  
**Engine:** `2.0.0-portfolio-integrity` | **Cost Model:** `costs-v1` (`base`)  
**Dataset:** `staging_candles_42465.json` (`42,465` candles, SHA-256 `f42b6b7339200ca1ca3dd6d165dc2c8354637ab4fd589da108f8cf706519a46c`)

---

## 1. Executive Decision & Safety Confirmation

- **Research Decision:** **DO NOT ACTIVATE, APPROVE, OR DEPLOY `WADE-SWEEP-BMS` OR ANY CONDITIONAL VARIANT.** None of the conditional entry hypotheses (`COND-A`–`COND-E`) or risk-management variants (`RM1`–`RM4`) pass all mandatory promotion gates.
- **Safety State:** `tradingExecution=false`, no exchange orders or production deployments were executed, `TONUSDT` remains disabled and unavailable, all historical experiment records (`EXP-WADE-V2-BASE` through `H6`) were preserved unmodified, and `main` was not merged.

---

## 2. Summary of Findings Across Stages 1–6

1. **Stage 1 (Evidence Integrity):** Verified `staging_candles_42465.json` (`42,465` candles, exact SHA-256) and reproduced `EXP-WADE-V2-BASE` (`227t`, `PF=1.0132`, `DD=29.82%`) and `EXP-WADE-V2-H5` (`193t`, `PF=1.1152`, `DD=25.64%`, `WF=3/4`) on `2.0.0-portfolio-integrity`.
2. **Stage 2 (Deep H5 Analysis):** `H5`'s apparent `+10.91%` return is highly asymmetric: `short` (`+41.28%`), `htf_ema_aligned` (`+38.56%`), `00–08 UTC` Asia (`+21.43%`), and `SOLUSDT`/`ETHUSDT` (`+13.30%`/`+6.86%`) generate all profits, whereas `long` (`-23.57%`, `33.47%` DD), `1h` (`-20.43%`, `28.78%` DD), `htf_ema_counter` (`-19.82%`), and `BTCUSDT`/`BNBUSDT` (`-5.84%`/`-1.07%`) drive losses.
3. **Stage 3 & 4 (Independent Hypotheses & Robustness):**
   - `EXP-WADE-COND-A` (`4h`-only): **`INSUFFICIENT_SAMPLE`** (`36` trades, `14` OOS; OOS reversed to `PF=0.5462`, `-4.85%`).
   - `EXP-WADE-COND-B` (`Short`-only): **`NO_SIGNIFICANT_IMPROVEMENT`** (`195` trades, `PF=1.3237`, `OOS PF=2.9145`, `4/4` symbols positive, **but** `Train` lost `-12.87%` (`PF=0.8702`), `WF=2/4`, `0/5` train grid positive, overall 95% net PnL CI `[-0.000200, +0.004276]` includes zero, and `DD=26.17%` > `20%` gate).
   - `EXP-WADE-COND-C` (`Asia`-only): **`DEGRADED`** (`168` trades, `PF=0.9999`, `comp_ret=-3.61%`, `DD=24.35%`).
   - `EXP-WADE-COND-D` (`4h+Short`) & `EXP-WADE-COND-E` (`4h+Short+Asia`): **`INSUFFICIENT_SAMPLE`** (`36` and `23` trades; `PF=0.8336` and `0.8974`; `WF=1/4`; `0/5` train grid positive).
4. **Stage 5 (Drawdown Mechanisms & Independent RM):** Drawdowns (`24–30%`) are caused by correlated multi-symbol concurrent exposure (up to `11–12` open positions, `8–9` losing simultaneously), stop-loss clustering (`73.8–76.2%` of SL exits within `24h` of a prior SL), and long losing streaks (`12–18` consecutive losses). Independent concurrency caps (`RM1`–`RM4`) reduce DD to `11.51%–19.93%` (`H5`), but shrink OOS samples below `30` (`17–26` trades) and mostly erase expectancy (`PF 1.0039–1.0086`, except `RM3-H5` at `PF=1.1423`, `OOS=23` trades).

---

## 3. Conclusion

The apparent advantages of `WADE-SWEEP-BMS` across `4h`, `short`, and `Asia` are **not** reproducible as a standalone, gate-passing edge. `4h` fails out-of-sample, `Asia` collapses standalone, `Short`-only is chronologically non-stationary (losing in `Train` and failing the `20%` DD gate), and combined filters lack sample size. `WADE-SWEEP-BMS` remains **REJECTED / DISABLED**.

---

## 4. Supporting Reports

- [wade-h5-conditional-performance-analysis.md](file:///home/deploy/Signal-engine/docs/wade-h5-conditional-performance-analysis.md)
- [wade-timeframe-direction-session-validation.md](file:///home/deploy/Signal-engine/docs/wade-timeframe-direction-session-validation.md)
- [wade-conditional-hypothesis-specifications.md](file:///home/deploy/Signal-engine/docs/wade-conditional-hypothesis-specifications.md)
- [wade-conditional-experiment-results.md](file:///home/deploy/Signal-engine/docs/wade-conditional-experiment-results.md)
- [wade-drawdown-mechanism-analysis.md](file:///home/deploy/Signal-engine/docs/wade-drawdown-mechanism-analysis.md)
