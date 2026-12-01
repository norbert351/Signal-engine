# 12. Dashboard Integration (`GET /nextgen/trade-evidence` v4)

## API & UI Extensions

- **`apps/api/src/dashboard.controller.ts`**: Upgraded trade-evidence payload to `ng-trade-evidence-api-v4`, exposing:
  - `archiveHealth` (`research/historical_data_preservation/archive_health.json`)
  - `selective1mReconstruction` (`research/historical_data_preservation/selective_1m_reconstruction.json`)
  - `historicalReplayComparison` (`research/historical_data_preservation/historical_replay_comparison.json`)
  - `bootstrapStressReport` (`research/historical_data_preservation/bootstrap_stress_report.json`)
- **`apps/api/src/dashboard.ui.ts`**: Extended Section `13. Trade Evidence` with:
  - **Archive Health** card (snapshot count, verified vs. corrupt/missing counts, compression ratio, free disk GB)
  - **Selective 1m Precision** card (before/after `EXACT`/`BOUNDED` counts, `135/135` resolved, `100,305` 1m candles examined, `1.5509R -> 0.0R` uncertainty reduction)
  - **Archive-Only Replay** card (`liveDatabaseConsulted: false`, restored row count, per-track `FULLY_REPRODUCIBLE` status)
- **`apps/api/src/dashboard.controller.spec.ts`**: Updated and verified within the `@signal-engine/api` Vitest suite (`6` files, `38` tests passed).
