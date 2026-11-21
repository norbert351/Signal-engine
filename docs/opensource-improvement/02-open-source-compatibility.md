# 02 — Open-Source Compatibility & Licensing Verification

**Date:** 2026-11-21

| Project | Version / Repo | Exact License | Commercial Use | Copyleft / Restrictions | Usage Decision |
|---|---|---|---|---|---|
| **Apache Arrow / PyArrow** (`apache/arrow`) | `pyarrow >= 18` | **Apache-2.0** | Yes | Permissive (attribution only) | **REUSE** for Parquet historical research catalog |
| **NumPy / Pandas** (`numpy`, `pandas`) | `numpy 2.5.5`, `pandas 2.3.3` (already installed) | **BSD-3-Clause** | Yes | Permissive | **REUSE** for clean-room vectorized pre-screener & `N_eff` stats |
| **NautilusTrader** (`nautechsystems/nautilus_trader`) | `main` | **LGPL-3.0** | Yes | LGPL-3.0 on modified/linked core libs | **STUDY ONLY** (`ParquetDataCatalog` schema pattern); do not import runtime |
| **Freqtrade** (`freqtrade/freqtrade`) | `develop` | **GPL-3.0** | Conditional | Strong copyleft; prohibits copying into non-GPL code | **STUDY ONLY** (`StoplossGuard` consecutive-loss cooldown pattern); clean-room TS implementation |
| **vectorbt** (`polakowo/vectorbt`) | `0.26.x` | **Apache-2.0 + Commons Clause** | **Restricted** | Prohibits selling products/services primarily built on it | **STUDY ONLY** (`Portfolio.from_signals` pattern); clean-room NumPy implementation |
| **OpenBB** (`OpenBB-finance/OpenBB`) | `4.x` | **Apache-2.0** | Yes | Permissive | **STUDY ONLY** (existing TS providers already sufficient) |
| **TA-Lib** (`TA-Lib/ta-lib`) | `0.4.x` / `0.6.x` | **BSD-3-Clause** | Yes | Permissive (requires `libta-lib` C binary) | **REJECT** (existing TS/Python indicators already parity-tested) |
