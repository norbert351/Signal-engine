# Signal Quality Comparison Report (Stage 10)

**Date:** 2026-11-20  
**Branch:** `feat/market-intelligence-enhancement`  
**Strategies Evaluated (Disabled/Research Only):** `ema-trend-pullback`, `market-structure-continuation` (`1h` entry / `4h` HTF, `10 bps` round-trip cost, `24h` max hold, `70/30` chronological OOS split)

---

## 1. Controlled Comparison Results

| Cohort | Trades | Win Rate | Unsized Gross Exp | Unsized Net Exp | Unsized PF | Hypothetical Comp Ret | Hypothetical Max DD |
|---|---:|---:|---:|---:|---:|---:|---:|
| **Baseline (All Signals)** | 2,781 | 39.55% | +0.000551 | -0.000449 | 0.9421 | -10.77% | 90.15% |
| **Intelligence Aligned (No Advisory Warnings)** | 2,578 | 38.87% | +0.000355 | -0.000645 | 0.9177 | -39.76% | 90.59% |
| **Intelligence Warned (HTF/MTF Conflict)** | 203 | 48.28% | +0.003044 | +0.002044 | 1.3043 | +48.12% | 30.69% |
| **OOS Baseline (Last 30% Chronological)** | 976 | 45.29% | +0.002924 | +0.001924 | 1.2827 | +246.26% | 43.45% |
| **OOS Intelligence Aligned** | 950 | 45.05% | +0.002686 | +0.001686 | 1.2476 | +192.34% | 43.30% |

---

## 2. Quantitative Conclusion

- Naive HTF-alignment filtering (`Intelligence Aligned`) **did not improve** `ema-trend-pullback` or `market-structure-continuation` (`PF 0.9177` vs `0.9421` baseline; `OOS PF 1.2476` vs `1.2827`).
- Countertrend/conflicting `Intelligence Warned` setups (`203` trades) actually showed higher `unsized_PF = 1.3043` in this sample.
- **Governance Implication:** This empirically validates Rule `14.2`—intelligence observations must remain **advisory context**, never converted into automatic strategy filters without independent out-of-sample validation.
