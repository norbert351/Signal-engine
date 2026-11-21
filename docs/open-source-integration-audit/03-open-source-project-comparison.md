# 03 — Open-Source Project Technical Comparison

**Date:** 2026-11-21

---

## A. NautilusTrader (`nautechsystems/nautilus_trader`)
- **Architecture:** Rust-native core (`crates/backtest`, `crates/model`, `crates/persistence`) with PyO3 Python bindings (`BacktestEngine`, `SimulatedExchange`, `ParquetDataCatalog` backed by Apache Arrow/DataFusion).
- **Strengths:** Nanosecond-precision event-driven replay, realistic matching/margin/funding simulation, Parquet catalog, strict research-to-live parity.
- **Fit for Signal Engine:** **Overkill for 15m/1h/4h OHLCV signal generation** right now (we do not execute orders or simulate L2/L3 orderbooks), **except** its `ParquetDataCatalog` / Apache Arrow columnar storage pattern is directly valuable for replacing 100MB+ JSON candle files.

## B. Freqtrade (`freqtrade/freqtrade`)
- **Architecture:** Python bot (`IStrategy`, `freqtrade/optimize/backtesting.py`, `hyperopt.py`, `freqtrade/protection/`, `freqtrade/rpc/telegram.py`).
- **Strengths:** Mature `CooldownPeriod` / `StoplossGuard` / `MaxDrawdown` protection patterns, clean Telegram alert formatting, dry-run separation.
- **Critical Blocker:** **GPL-3.0 license** prohibits copying or linking code into a proprietary/commercial codebase without open-sourcing the derivative work, and `IStrategy` / `hyperopt` encourages curve-fitting parameter spaces without dependence-aware `N_eff` or event purging. **Study patterns only; never import.**

## C. QuantConnect LEAN (`QuantConnect/Lean`)
- **Architecture:** C# (.NET) core engine (`Engine/`, `Common/Data/`, `Algorithm.Framework/`) with Python.NET (`pythonnet`) bridge.
- **Strengths:** Institutional multi-asset event-driven engine, Apache-2.0 license.
- **Fit for Signal Engine:** **Incompatible stack.** Introducing a .NET CLR + `pythonnet` runtime alongside NestJS + Python FastAPI adds massive operational and memory overhead (>7.8GB host RAM constraint) with zero benefit over our existing TypeScript/Python engines.

## D. OpenBB (`OpenBB-finance/OpenBB`)
- **Architecture:** Python modular platform (`openbb_core`, `openbb_platform`) using `Fetcher[Q, R]` and Pydantic `standard_models` (`OBBject`).
- **Strengths:** Apache-2.0 license, clean provider-agnostic query/result normalization.
- **Fit for Signal Engine:** Our `packages/market-data` (`BinanceUsdMProvider`, `TwelveDataProvider`) already handles our exact 2 providers cleanly in TypeScript with Twelve Data credit-budget protection. OpenBB's `Fetcher[Q, R]` pattern is worth **studying** if we add macro/on-chain providers in Python, but wrapping Binance/Twelve Data in OpenBB adds unnecessary dependency bloat.

## E. vectorbt (`polakowo/vectorbt`)
- **Architecture:** NumPy/Pandas/Numba-accelerated vectorized backtesting (`Portfolio.from_signals`, `IndicatorFactory`).
- **Strengths:** 10x–100x faster multi-symbol parameter/hypothesis sweeps than bar-by-bar loops.
- **Critical Limitations & License:**
  1. Vectorized simulation approximates intrabar SL/TP collisions and cannot match our `outcome-v3` LTF collision + `AMBIGUOUS_INTRABAR` + partial-exit leg accuracy.
  2. **License (`Apache 2.0 + Commons Clause`):** Fair-code license restricts selling commercial products/services primarily built on it (and `VectorBT Pro` is closed-source). Fine only as an **isolated internal offline research tool** if legal terms are respected, or better yet, replicate vectorized NumPy/Numba pre-screening directly without Commons Clause encumbrance.

## F. TA-Lib (`TA-Lib/ta-lib`)
- **Architecture:** C library with Python/Node wrappers, BSD-3-Clause license, 150+ technical indicators & candlestick patterns (`CDL*`).
- **Fit for Signal Engine:** Our `packages/core/src/indicators.ts` and `services/research` already compute EMA, ATR, ADX, RSI, MACD, Bollinger, and relative volume with verified TS/Python parity. Adding a C-library build dependency (`libta-lib`) to Docker images for indicators we already have — or for generic candlestick patterns that failed in prior milestones — adds deployment friction without solving our core problem (signal edge discovery).
