# 04. Excursion Boundary Corrections (v2)

**TypeScript:** `packages/core/src/excursion-and-exit-regime.ts` (`reconstructTradeExcursion`)  
**Python:** `scripts/run_trade_evidence_programme.py` (`reconstruct_excursion_and_exit_regime`)  
**Artifact:** `research/evidence_reliability/excursion_coverage.json`

- **Exact (`TIME` exits, `OPEN` entry, 0 missing bars):** `6,560` trades (**14.25%**).
- **Bounded (`SL`/`TP` intrabar exits):** `39,447` trades (**85.71%**) — post-exit exit-candle wicks are **never** reported as exact `mfeR`/`maeR` (`mfeR = null`, `maeR = null`), instead reporting `[lowerBoundR, upperBoundR]`.
- **Ambiguous (`AMBIGUOUS_SL`):** `16` trades (**0.03%**).
- **Unavailable:** `0` (`0.0%`). Exit Regime Coverage: **100.0%**.
