# 07 — Licensing, Security & Maintenance Audit

**Date:** 2026-11-21

| Project | License | Commercial Use | Copyleft / Restrictions | Runtime / Stack | Maintenance | Security / Ops Risk |
|---|---|---|---|---|---|---|
| **NautilusTrader** (`nautechsystems/nautilus_trader`) | **LGPL-3.0** | Yes | Modifying/redistributing core Rust/Cython libs triggers LGPL-3.0 | Rust + Python 3.11+ | Very active | Heavy Rust/wheel build; overkill for OHLCV |
| **Freqtrade** (`freqtrade/freqtrade`) | **GPL-3.0** | Conditional | **Strong copyleft:** linking/embedding into distributed product requires GPL-3.0 | Python 3.10+ | Very active | **High legal risk** if code is copied; study patterns only |
| **QuantConnect LEAN** (`QuantConnect/Lean`) | **Apache-2.0** | Yes | Permissive (attribution/notice) | C# (.NET) + Python.NET | Very active | **High ops risk:** .NET CLR in 7.8GB host RAM |
| **OpenBB** (`OpenBB-finance/OpenBB`) | **Apache-2.0** | Yes | Permissive (attribution/notice) | Python 3.10–3.12 | Very active | Large transitive dependency tree if full platform installed |
| **vectorbt** (`polakowo/vectorbt`) | **Apache-2.0 + Commons Clause** | **Restricted** | **Commons Clause** prohibits selling products/services primarily built on it; Pro is closed-source | Python + Numba/NumPy | OSS repo slower; focus shifted to VBT Pro | **License risk** for commercial SaaS/platform |
| **TA-Lib** (`TA-Lib/ta-lib`) | **BSD-3-Clause** | Yes | Permissive | C library + Python wrapper | Stable / mature | Requires `libta-lib` C binary in Docker images |
