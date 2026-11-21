# 10 — Final Recommendation

**Date:** 2026-11-21

---

## 1. Direct Answers

1. **Which components should we reuse?**
   - **None verbatim via heavy framework imports** (`freqtrade` is GPL-3.0; `vectorbt` has Commons Clause; `LEAN` requires .NET CLR; `NautilusTrader` is LGPL-3.0 + Rust for tick/L2 execution we don't need). Instead, reuse standard permissive ecosystem libraries (`pyarrow` for Parquet) and our own already-built `outcome-v3`, `regime-v2`, `rolling-walk-forward`, `dependence-analysis`, and `qualification-engine`.
2. **Which should we adapt (study & implement cleanly)?**
   - **NautilusTrader `ParquetDataCatalog` pattern** -> `pyarrow` Parquet catalog in `services/research`.
   - **vectorbt `Portfolio.from_signals` pattern** -> pure NumPy/Pandas vectorized pre-screener in `services/research`.
   - **Freqtrade `protections/` (`StoplossGuard`, `CooldownPeriod`) & `rpc/telegram.py` formatting** -> clean-room TypeScript in `packages/core` and `apps/worker`.
   - **OpenBB `Fetcher[Q, R]` pattern** -> only if adding new orthogonal research data feeds (funding/OI/macro) in `services/research`.
3. **Which should we reject?**
   - **QuantConnect LEAN** (incompatible .NET runtime, high RAM overhead).
   - **Freqtrade runtime/hyperopt** (GPL-3.0 license + overfitting-prone hyperopt without `N_eff` or event purging).
   - **NautilusTrader `BacktestEngine`** (unnecessary Rust/L2 complexity for 1h/4h OHLCV).
   - **TA-Lib** (C-library build friction for indicators we already compute with TS/Python parity).
   - **Direct `vectorbt` dependency** (Commons Clause commercial restriction).
4. **What should we continue building ourselves?**
   - Canonical event identity (`evt-v1`), signal identity (`sig-id-v1`), `outcome-v3` (LTF + `AMBIGUOUS_INTRABAR`), `regime-v2`, `rolling-walk-forward`, `dependence-analysis` (`N_eff`), `qualification-engine`, shadow lifecycle, and **new orthogonal signal hypotheses** (since finding a statistical edge is our real bottleneck).
5. **Three highest-value integration opportunities:**
   1. `pyarrow` Parquet research catalog (NautilusTrader pattern).
   2. Pure NumPy/Pandas vectorized hypothesis pre-screener + Python `N_eff`/WF parity (vectorbt pattern).
   3. Clean-room `StoplossGuard` / `CooldownPeriod` protections & alert formatting (Freqtrade pattern).
6. **Next implementation milestone:**
   - **Parquet Research Catalog + Vectorized Hypothesis Pre-Screener + New Orthogonal Signal Discovery** (testing funding/OI/volatility-compression/sweep hypotheses on `304,304+` candles).
7. **Estimated development effort saved:**
   - Adopting Parquet + vectorized NumPy pre-screening saves **2–3 weeks** of slow JSON/JS sweep iteration time while avoiding **4–8 weeks** of wasted framework migration/licensing debt that importing LEAN, NautilusTrader, or Freqtrade would cause.
8. **Risks that could make integration counterproductive:**
   - Licensing contamination (GPL-3.0 / Commons Clause), TS/Python parity drift, dual backtest engines giving conflicting numbers, or mistaking fast vectorized sweeps for realistic `outcome-v3` validation.
