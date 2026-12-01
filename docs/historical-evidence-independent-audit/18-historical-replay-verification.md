# 18. Audit E: Historical Replay Verification

## Independent Archive-Only Entry Point (`scripts/verify_replay_signoff.py`)

- Built a separate archive-only replay entry point (`scripts/verify_replay_signoff.py`) that restores `snap-46d5ca6a3d242516` directly and never imports or invokes any Postgres candle loader (`load_candles`).
- Independently reproduced `NX-INTRA-1H-MS-REGIME-V1` (`TRACK_A_INTRADAY`), `NX-SWING-1D-DONCHIAN-TREND-V1` (`TRACK_B_SWING`), and `SQ-SWING-4H-DAILY-PULLBACK-V1` (`SIGNAL_QUALITY`) with `all3MatchExpansion: true` (`signoff_replay_verification.json`).

## 12-Evaluation Expansion Audit (`historical_replay_expansion.json`)

- `12/12` frozen evaluations (`4` Track A Intraday, `4` Track B Swing, `4` Signal Quality) classified `FULLY_REPRODUCIBLE` with `0` trade-level entry/exit price, exit-reason, or net-R mismatches and `historicalDataIndependencePassed: true`.
- **Poisoning scope documented**: `audit_historical_replay.py` poisoned `rb.load_candles` and `rsq.load_candles`. While other scripts (`run_historical_preservation_programme.py._psql_query`, `backfill_nextgen_history.py`) contain Postgres helpers, `verify_replay_signoff.py` confirms by construction that `evaluate_symbol_strategy` and `eval_sq_symbol` take in-memory `cache[(sym, tf)]` bars exclusively and touch zero DB paths.
