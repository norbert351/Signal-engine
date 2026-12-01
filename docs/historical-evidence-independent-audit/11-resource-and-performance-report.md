# 11. Resource & Performance Report

- **Audit 1 (`audit_archive.py`)**: Verified `1,979,192`-candle production snapshot twice + 5 controlled snapshots + 3 restorations + 8 corruption cases cleanly.
- **Audit 2 (`audit_excursion_1m.py`)**: Verified all `135` trades & `60`-trade stratified sample sequentially.
- **Audit 3 (`audit_retrieval_budget.py`)**: Verified `794,112` local `1m` candles and `0` network imports.
- **Audit 4 (`audit_bootstrap.py`)**: Sequential 46k-scale bootstrap up to `25,000` iterations (`824.049s`, peak traced memory `0.887 MB`).
- **Audit 5 (`audit_historical_replay.py`)**: `12` frozen evaluations replayed from restored archive in `90.492s` (`liveDbAccessBlockedByCode: true`).
- **Audit 6 (`audit_runtime_safety.py`)**: Verified all `9` safety invariants in `< 5s`.
