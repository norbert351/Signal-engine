# 07. Open-Source Tooling and GitHub Project Review

**Status:** PASS — **0 new runtime dependencies required or installed.**

| Project | Existing Overlap | Audit Benefit | License | Resource Cost (on 7.8 GiB VPS) | Decision |
|---|---|---|---|---|---|
| **NumPy** (`numpy/numpy`) | Already pinned in `services/research/requirements.txt` (`>=2.1,<3`) inside research container | Vectorized reference checks in research container | BSD-3-Clause | Low (already in container) | `ALREADY_COVERED` |
| **SciPy** (`scipy/scipy`) | Basic stats implemented in TS/Python stdlib | Independent exact Fisher/t-test/CI verification | BSD-3-Clause | Medium (~120 MB) | `EVALUATE_LATER` |
| **Scikit-learn** (`scikit-learn/scikit-learn`) | Calibration (`brier`, `logLoss`, `ece`) in `signal-quality-engine.ts` | Independent calibration benchmark if ML models adopted later | BSD-3-Clause | Medium-High | `REJECT` (not needed now) |
| **Polars** (`pola-rs/polars`) | `pandas>=2.2,<3` in `services/research/requirements.txt` | Faster large-table processing if dataset grows 10x | MIT | Medium | `EVALUATE_LATER` |
| **Pandera** (`unionai-oss/pandera`) | Data integrity in `data-integrity.ts` | Schema validation for Python data pipelines | MIT | Low | `EVALUATE_LATER` |
| **ruptures** (`deepcharles/ruptures`) | Causal variance-ratio in `detectCausalChangePoint` | Offline change-point benchmark (caution: many offline methods are non-causal) | BSD-2-Clause | Low | `REJECT` (risk of non-causal offline leakage) |
| **hmmlearn** (`hmmlearn/hmmlearn`) | Deterministic `classifyMarketRegimes` (`regime-intelligence.ts`) | Experimental HMM regime comparison | BSD-3-Clause | Medium | `REJECT` (non-deterministic EM fit risks lookahead) |
| **vectorbt** (`polakowo/vectorbt`) | Existing Python/TS parity backtester | Portfolio vectorized benchmark | Apache-2.0 (free) / Pro (commercial) | High RAM | `REJECT` (licensing + high RAM + competing engine) |
| **Freqtrade** (`freqtrade/freqtrade`) | Execution & strategy engine | None (incompatible execution architecture) | GPL-3.0 | High | `REJECT` (GPL-3.0 + execution engine prohibited) |
| **NautilusTrader** (`nautechsystems/nautilus_trader`) | Execution & backtesting engine | None (would require full platform rewrite) | LGPL-3.0 | Very High | `REJECT` (competing engine, excessive migration cost) |
