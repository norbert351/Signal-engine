# 11 — Drawdown Attribution (`BFG_SL_MIN15__R6`)

## 1. Worst Drawdown Episode (`18.45%`)
- **Peak -> Trough:** `2026-06-28T21:00Z` -> `2026-10-14T01:00Z` (`73` trades, `-19.99R`).
- **Primary Driver:** BTC transitional / counter-trend regime (`TRANSITIONING`: `n=37, PF=0.6540, -9.05R`; `WEAK_UPTREND`: `n=13, PF=0.5473, -3.94R`; `WEAK_DOWNTREND`: `n=6, PF=0.0066, -4.29R`).
- **Worst Symbols in Episode:** `BCHUSDT` (`-4.27R`), `APTUSDT` (`-3.26R`), `ADAUSDT` (`-3.15R`), `DOGEUSDT` (`-2.63R`).

## 2. Controlled Risk Alternatives (Identical `BFG_SL_MIN15` Signals)
| Risk Variant | Accepted | PF | OOS PF | Comp. Return (%) | Max DD (%) |
| :--- | ---: | ---: | ---: | ---: | ---: |
| `R0_BASELINE` | 335 | 1.2875 | 2.0295 | +36.82% | 26.74% |
| `R6_CORR07_CD1_48H` (Frozen Config B) | 334 | 1.3271 | 1.8966 | +19.04% | **18.45%** |
| `R6_CORR06_CD1_48H` (`minCorr=0.6`) | 334 | 1.3271 | 1.8966 | **+26.48%** | **14.75%** |
| `R6_CORR07_CD2_24H` | 335 | 1.2875 | 2.0295 | +14.56% | 18.67% |
| `R6_CORR07_MAXCONC3` | 226 | 1.3679 | 1.6850 | +22.23% | 13.78% |
| `R6_VOLBASE15_075PCT` | 334 | 1.3271 | 1.8966 | +12.06% | 11.48% |

**Conclusion:** `18.45%` DD under `R6` is structurally explained by `correlationExposure` scaling down simultaneous correlated short risk (`26.74% -> 18.45%`). Tightening `minCorrThreshold` from `0.7` to `0.6` further reduces DD to `14.75%` without losing any trades (`334`).
