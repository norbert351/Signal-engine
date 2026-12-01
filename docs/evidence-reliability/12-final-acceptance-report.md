# 12. Final Acceptance Report — Evidence Reliability & Reproducibility Programme

**Date:** 2026-12-01  
**Branch:** `research/evidence-reliability` (parent commit `07372c4`)  
**Verdict:** **COMPLETE WITH LIMITATIONS** (`tradingExecution=false`, `autoPromotionAllowed=false`, `autoRetrainAllowed=false`)

## A. Implementation Summary
1. **Immutable Market-Data Snapshots & Fixed Evaluation Boundaries** (`packages/core/src/immutable-market-snapshot.ts`, `scripts/evidence_reliability.py`): Deterministic canonical ordering `(symbol, timeframe, openTimestamp)`, decimal preservation, dual SHA-256 checksums, `Object.freeze` isolation, explicit `LEGACY_UNFROZEN` tagging, and fixed UTC timestamp boundaries (`fixed-utc-v1`) replacing `int(n * 0.75)`.
2. **Exit-Boundary MFE/MAE Corrections (`excursion-v2`)** (`packages/core/src/excursion-and-exit-regime.ts`, `scripts/run_trade_evidence_programme.py`): Distinguishes `EXACT` (`TIME` exits) vs `BOUNDED` (`SL`/`TP` intrabar exits with `[lowerBoundR, upperBoundR]` and `null` exact R) vs `AMBIGUOUS` (`AMBIGUOUS_SL`) vs `UNAVAILABLE`, preventing post-exit exit-candle wicks from inflating exact MAE/MFE.
3. **Deterministic PCG32-XSH-RR Bootstrap & Parity** (`packages/core/src/pcg32-bootstrap.ts`, `scripts/evidence_reliability.py`): Replaced Mulberry32 (TS) and MT19937 (Python) with identical 64-bit state `PCG32-XSH-RR` + Hyndman-Fan Type 7 linear percentiles (`boot-v1`).
4. **Dashboard Reliability Integration** (`apps/api/src/dashboard.controller.ts`, `apps/api/src/dashboard.ui.ts`): Added Snapshot Reliability, MFE/MAE Reliability (v2), and Bootstrap Reproducibility cards to `13. Trade Evidence`.

## B. Snapshot Reproducibility
- **Snapshot ID:** `snap-7ab03c9e35977f2d` (`snapshotChecksum`: `7ab03c9e35977f2db9c88dbe15194b71916a3693cf810eac746de53089613d11`).
- **Live Ingestion & Mutation Isolation:** Verified in `evidence-reliability.spec.ts` (order independence, live candle addition/update/deletion isolation, duplicate/missing candle detection, fixed UTC boundary stability).

## C. Excursion Reconstruction (`excursion-v2`, 46,023 trades)
- `EXACT` MFE / MAE: `6,560` (**14.25%**)
- `BOUNDED` MFE / MAE: `39,447` (**85.71%**)
- `AMBIGUOUS` MFE / MAE: `16` (**0.03%**)
- `UNAVAILABLE`: `0` (**0.0%**) | Exit Regime Coverage: **100.0%**
- Manual verification: `52` synthetic fixtures (`evidence-reliability.spec.ts`) + `25` historical fixtures (`manual_verification_fixtures.json`).

## D. Bootstrap Reproducibility
- **PRNG:** `PCG32-XSH-RR` (`pcg32-v1`, `seed=42, seq=1`, `1000` resamples, `boot-v1`).
- **TS / Python Parity:** Bit-for-bit identical 16-element `uint32` vectors, identical `sampledIndicesPreview`, `mean = 0.363268`, `SE = 0.15011`, `CI = [0.074875, 0.654545]`.

## E. Performance & Protected State
- **Pipeline Runtime:** `242.132s` total (`10.258s` snapshot hashing) across `20` strategies / `46,023` trades; `3124 MB` available RAM, `18G` free disk.
- **Protected State:** `EXP-08` (`b62f70677f206c08`, `RUNNING`), `EXP-09` (`f97254aabcaeb0b8`, `RUNNING`), `EXP-10` (`6c454019d7daddf2`, `OWNER_APPROVED`, `started_at = NULL`, no cron, `EXP10_ENABLED` unset), `TONUSDT` (`enabled=f, available=f`), all strategies `DISABLED`, `tradingExecution=false`, `autoPromotionAllowed=false`, `autoRetrainAllowed=false`.

## F. Remaining Limitations
- Full historical candle arrays are hashed in `snapshot_manifest.json` rather than duplicated as multi-hundred-MB raw candle blobs in Git; re-running from DB requires the same `market_candles` rows up to `oosEndMs` (or an external/gitignored candle archive).
- Intrabar `SL`/`TP` trades remain `BOUNDED` (85.71%) because 1m/tick lower-timeframe data was not fetched for all 46,023 historical trades.
