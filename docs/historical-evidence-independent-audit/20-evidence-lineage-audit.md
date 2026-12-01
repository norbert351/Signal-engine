# 20. Cross-Audit Evidence Lineage

Tracing the full pipeline (`end_to_end_evidence_lineage.json`):

1. **Original Market Candles (`signal_engine_staging.market_candles`)** -> **Immutable Archive (`snap-46d5ca6a3d242516`)**:
   - Input/Output checksum: `e27da445582d0b54bc988f37fa7f2e115145f6f36fdba3f0b45d54dffa5e7501` (`1,979,192` rows, `19` symbols, `15m/1h/4h/1d`, `[1701302400000, 1796084100000]`).
   - Independently verified via `sha256sum`, `zstd -dc | sha256sum`, and `zstd -dc | wc -l`.
2. **Archive -> Strategy Replay (`verify_replay_signoff.py`, `audit_historical_replay.py`)**:
   - `12/12` frozen evaluations `FULLY_REPRODUCIBLE` without live DB access (`NX-SWING-1D-DONCHIAN-TREND-V1`: `403` raw -> `108` accepted, `netExpectancyR=0.2792`, `maxDrawdownPct=8.7235`).
3. **Trade Evidence (`trade_evidence.jsonl`) -> Selective 1m Reconstruction (`verify_excursion_signoff.py`)**:
   - `135/135` trades independently verified `EXACT`, `0` parent mismatches, `0` resolving-bar causality violations; original `trade_evidence.jsonl` preserved unmodified.
4. **Chronological Replay -> Clustering & PCG32 Bootstrap (`verify_bootstrap_signoff.py`, `audit_bootstrap.py`)**:
   - `6/6` PCG32 reference vector match, `21/21` TS/Python parity, `1,000..25,000` iteration convergence verified (`SE=4.6e-05`).
5. **Lineage Discrepancies Found & Resolved**:
   - Reconciled the `794,112` vs `643,480 + 150,575` `1m` row-count mismatch (`+57` live `binance_usdm` rows ingested between `07:50` and `07:51 UTC`).
   - Clarified `bot_runtime_state.telegram_signal_delivery` (`paused=false` in DB, gated by `0` enabled strategies & authorization check).
