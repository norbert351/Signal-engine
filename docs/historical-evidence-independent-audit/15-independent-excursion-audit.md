# 15. Audit B: Independent Excursion Audit

## Standalone Verification (`scripts/verify_excursion_signoff.py`)

- Implemented a completely separate verification script (`scripts/verify_excursion_signoff.py`) that does **not** import `audit_excursion_1m.py`, `run_historical_preservation_programme.py`, or `reconstructExcursionWith1mCandles`.
- Loaded original immutable trade records directly from `research/trade_evidence_programme/trade_evidence.jsonl` and queried `1m` + parent exit candles directly from `signal_engine_staging.market_candles`.
- Output written to `research/historical_evidence_independent_audit/signoff_excursion_135_verification.json`.

## Results

- **Trades independently verified**: `135/135` (including the `seed=20261201` stratified `60`-trade sample)
- **`EXACT` verified count**: `135/135`
- **Parent-candle OHLC mismatches**: `0`
- **One-sided resolving-bar bounded cases**: `0`
- **Mismatches vs. `independent_excursion_all_135.json`**: `0`
- **Mean / Median uncertainty reduction**: `1.5509R -> 0.0R` (mean reduction `1.5509R`, median reduction `1.3049R`).
- Original `trade_evidence.jsonl` was not modified.
