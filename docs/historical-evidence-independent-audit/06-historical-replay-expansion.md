# 06. Audit 5: Historical Replay Expansion Across 12 Frozen Evaluations

## Archive-Only Replay (`historical_replay_expansion.json`)

- **Live Database Access Enforced**: `rb.load_candles` and `rsq.load_candles` were poisoned to raise `PROHIBITED_LIVE_DB_READ` during replay (`liveDbAccessBlockedByCode: true`).
- **Snapshot Restored**: `snap-46d5ca6a3d242516`, `1,979,192` rows, checksum `e27da445582d0b54bc988f37fa7f2e115145f6f36fdba3f0b45d54dffa5e7501`.
- **Evaluations Replayed**: `12` total (`3` original + `9` additional: `4` Track A Intraday, `4` Track B Swing, `4` Signal Quality) in `90.492s`.
- **Result**: `12/12` classified `FULLY_REPRODUCIBLE` with `0` trade-level price, exit-reason, or net-R mismatches against `trade_evidence.jsonl`, `equity_replay_report.json`, and `cluster_adjusted_statistics.json`.
- **Historical Data Independence Test**: Mutating (add/update/delete) a disposable live dataset left restored archive replay checksums `100%` unchanged (`historicalDataIndependencePassed: true`).
