# 08. Archive-Only Historical Evaluation Replay

## Reproducibility Requirement

A historical Signal Engine evaluation must be reproducible solely from the immutable candle archive without querying the live PostgreSQL database.

## Observed Replay Results (`research/historical_data_preservation/historical_replay_comparison.json`)

- `liveDatabaseConsulted`: `false`
- `snapshotId`: `snap-46d5ca6a3d242516`
- `restoredRowCount`: `1,979,192`
- `restoredChecksum`: `e27da445582d0b54bc988f37fa7f2e115145f6f36fdba3f0b45d54dffa5e7501`
- `archiveReplaySeconds`: `30.842s`

### Track Comparisons

All three representative evaluations returned `FULLY_REPRODUCIBLE` with exact agreement on `rawTrades`, `acceptedTrades`, `netExpectancyR`, `maxDrawdownPct`, `clusterCount`, and `ci95`:

1. **Track A (`NX-INTRA-1H-MS-REGIME-V1`)**: `FULLY_REPRODUCIBLE`
2. **Track B (`NX-SWING-1D-DONCHIAN-TREND-V1`)**: `FULLY_REPRODUCIBLE`
3. **Signal Quality (`SQ-SWING-4H-DAILY-PULLBACK-V1`)**: `FULLY_REPRODUCIBLE`
