# 13. Final Acceptance Report

## Programme Verdict: `COMPLETE WITH LIMITATIONS`

All five workstreams (Workstreams A–E) of the **Historical Data Preservation, Selective Precision Reconstruction & Research Reproducibility** programme are implemented, integrated, and verified on branch `research/historical-data-preservation`.

## Summary of Verified Deliverables

1. **Workstream A — Immutable Candle Archive (`scripts/historical_archive.py`, `tests/test_historical_archive.py`)**:
   - Content-addressed `zstd` archive (`data/research-archive/`, gitignored) with `0o444` immutability, SHA-256 verification, corruption/missing-object detection, and index rebuild.
   - Snapshot `snap-46d5ca6a3d242516` preserves `1,979,192` candles (`248,056,197` -> `50,817,038` bytes, `4.88x` compression, `0` corrupt, `0` missing, `0` orphaned).
2. **Workstream B — Selective 1m Excursion Reconstruction (`packages/core/src/historical-archive.ts`)**:
   - Zero external network calls (`externalNetworkCalls: 0`), `19` local `1m` symbols used.
   - Selected `135` high-uncertainty `BOUNDED` trades (`100,305` `1m` candles examined), resolving `135/135` to `EXACT` (`6,560 -> 6,695` `EXACT`, `39,447 -> 39,312` `BOUNDED`, `16` `AMBIGUOUS`) and reducing batch uncertainty from `1.5509R` to `0.0R`.
3. **Workstream C — Deterministic `PCG32-XSH-RR` Bootstrap Stress Testing**:
   - Exact TypeScript/Python parity across seeds and cluster structures; `46,023`-trade scale (`1,500` clusters, `200` iterations, `seed=42`) completed in `0.656s` (`mean=0.099992`, `95% CI=[0.099893, 0.100073]`).
4. **Workstream D — Archive-Only Replay (`liveDatabaseConsulted: false`)**:
   - Restored `1,979,192` candles (`checksum: e27da445582d0b54bc988f37fa7f2e115145f6f36fdba3f0b45d54dffa5e7501`) and reproduced Track A (`NX-INTRA-1H-MS-REGIME-V1`), Track B (`NX-SWING-1D-DONCHIAN-TREND-V1`), and Signal Quality (`SQ-SWING-4H-DAILY-PULLBACK-V1`) as `FULLY_REPRODUCIBLE` in `30.842s`.
5. **Workstream E — Dashboard & Full Regression**:
   - `GET /nextgen/trade-evidence` (`ng-trade-evidence-api-v4`) and Section `13. Trade Evidence` UI cards updated.
   - Full regression passed: `core` (`35` files, `189` tests), `api` (`6` files, `38` tests), `worker` (`9` files, `59` tests), Python `unittest` (`17` tests in `0.456s`).

## Outstanding Limitation (Basis for `COMPLETE WITH LIMITATIONS`)

- Within the bounded selective-1m compute budget (`<= 500` trades, `<= 100,000` 1m candles per pass, `0` paid external APIs), `135` high-uncertainty `BOUNDED` trades were resolved to `EXACT`, while **`39,312` `BOUNDED` trades** and **`16` `AMBIGUOUS` trades** remain outside the single-batch `100,000`-candle selective 1m budget (or lack local `1m` coverage).
