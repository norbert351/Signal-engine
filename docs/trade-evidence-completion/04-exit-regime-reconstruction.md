# 04. Causal Exit Regime Reconstruction

**TypeScript Module:** `packages/core/src/excursion-and-exit-regime.ts` (`reconstructCausalExitRegime`)  
**Python Implementation:** `scripts/run_trade_evidence_programme.py` (`btc_reg_map` at `exit_ms`)  
**Coverage:** **46,021 / 46,021 (`100.0%`)**

## 1. Causal Boundary

- TypeScript `reconstructCausalExitRegime()` filters strictly to `complete !== false && closeTime <= exitTimeMs` and delegates to `classifyMarketRegimes()` (`regime-intelligence.ts`), requiring `>= 60` closed bars.
- Python `reconstruct_excursion_and_exit_regime()` looks up the causal BTC regime at `t.exit_ms` (`btc-regime-causal-v1`) with `exitRegimeTimestamp = iso_utc(t.exit_ms)`.
- Observed exit regime distribution across all 46,021 trades: `TREND_UP: 17,333`, `TREND_DOWN: 19,468`, `RANGE: 9,220`.
