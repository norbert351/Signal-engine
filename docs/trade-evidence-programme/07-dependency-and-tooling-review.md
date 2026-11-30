# 07. Dependency and Tooling Review

- **New runtime npm packages added:** `0`
- **New Python packages added:** `0`
- **New DB migrations added:** `0`
- **Existing stack reused:** `@signal-engine/core` (TypeScript), Python 3 stdlib + `run_nextgen_backtests.py` + `run_signal_quality_research.py` + `backfill_nextgen_history.py` (using `signal_engine_staging` PostgreSQL `market_candles`), and `numpy`/`pandas` already pinned in `services/research/requirements.txt`.
- Rejected `vectorbt`, `Freqtrade`, and `NautilusTrader` to avoid competing execution/backtest architectures and GPL/resource overhead.
