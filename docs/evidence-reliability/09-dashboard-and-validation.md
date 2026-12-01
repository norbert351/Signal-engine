# 09. Dashboard and Continuous Validation Integration

**Files:** `apps/api/src/dashboard.controller.ts` (`ng-trade-evidence-api-v3`), `apps/api/src/dashboard.ui.ts` (`13. Trade Evidence`)

- Added **Snapshot Reliability** card (`snapshotStatus`, `snapshotId`, candle count).
- Added **MFE Reliability (v2)** and **MAE Reliability (v2)** cards distinguishing `Exact` (`14.25%`) vs `Bounded` (`85.71%`) vs `Ambiguous` (`0.03%`).
- Added **Bootstrap Reproducibility** card (`PCG32-XSH-RR`, `boot-v1`, `seed=42`, `1000x`, `TS/Py Parity: EXACT`).
