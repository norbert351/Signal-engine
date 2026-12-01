# 12. Final Acceptance Report

## A. Overall Verdict: `COMPLETE WITH LIMITATIONS`

All six audit areas (Audits 1–6) and cross-workstream lineage verification were executed independently on branch `research/historical-evidence-independent-audit` (parent `f58e042`), verified defects were remediated with deterministic tests, and the full monorepo regression suite passed.

## B. Audit 1 — Archive Multi-Snapshot Integrity & Restoration

- Production snapshot `snap-46d5ca6a3d242516` (`1,979,192` candles) passed both `verify_archive_snapshot` and the independent verifier (`independent_verify_snapshot`).
- `5` controlled snapshots (initial, identical deduplicated, added candles, corrected candles, different universe) all passed `5/5` with verifier agreement.
- `3/3` independent restorations (including missing-index rebuild) succeeded with exact checksum and row-count equality.
- `8/8` corruption scenarios + interrupted creation + interrupted restoration + quarantine succeeded cleanly (`0` corrupt objects marked `VERIFIED`).

## C. Audit 2 — Independent Excursion Verification

- Verified all `135` selected trades and a `60`-trade stratified sample (`seed=20261201`): `135/135` verified `EXACT`, `0` parent-candle mismatches, `0` one-sided resolving-bar bounded cases (`meanOrigWidthR: 1.5509R -> 0.0R`, `medianUncertaintyReductionR: 1.3049R`).
- Remediated resolving-1m-bar opposite-wick causality in `packages/core/src/historical-archive.ts`.

## D. Audit 3 — Retrieval Budget & Provenance

- Local `signal_engine_staging.market_candles` inventory: `794,112` `1m` records (`643,480` `binance_usdm_backfill` from `2026-11-28`, `150,575` `binance_usdm`).
- New `1m` records ingested by preservation programme: `0`; external network imports: `0` (AST-verified).
- Identified and fixed a `+305` (`100,305 / 100,000`) examined-candle overrun caused by `+ 60` vs `period_ms // 60_000` estimation and missing cumulative stop.

## E. Audit 4 — Bootstrap Statistical Stability

- Exact 6/6 PCG32-XSH-RR reference vector match (`seed=42, seq=54`).
- Tested `5` seeds (`1, 42, 12345, 987654321, 4294967295`), progressive iterations at 46k scale (`1,000` to `25,000`, `0.887 MB` peak, `SE` converged to `4.6e-05`), `13` cluster structures, and `21/21` TS/Python parity checks (`exactParity: true`).

## F. Audit 5 — Historical Replay Expansion

- Replayed `12` frozen evaluations (`3` original + `9` additional across Track A Intraday, Track B Swing, Signal Quality) with live DB candle reads blocked in code (`PROHIBITED_LIVE_DB_READ`): `12/12` `FULLY_REPRODUCIBLE` with `0` trade-level price, exit-reason, or net-R mismatches, and `historicalDataIndependencePassed: true`.

## G. Audit 6 — Direct Runtime Safety

- All `9` safety invariants verified `PASS`: `EXP-08` (`RUNNING`, `b62f70677f206c08`), `EXP-09` (`RUNNING`, `f97254aabcaeb0b8`), `EXP-10` (`OWNER_APPROVED`, `started_at=NULL`, `6c454019d7daddf2`, no cron, `EXP10_ENABLED` unset), `strategy_configs` (`6/6` disabled/unapproved), `strategy_evaluation_registry` (`6/6` disabled/unapproved), `event_strategy_configs` (`3/3` disabled), `tradingExecution` literal `false`, `autoPromotionAllowed` literal `false`, `autoRetrainAllowed` literal `false`, `TONUSDT` (`enabled=false, available=false`), and `bot_runtime_state.telegram_signal_delivery`.

## H. Remaining Limitations

1. `39,312` `BOUNDED` and `16` `AMBIGUOUS` trades remain outside the single-batch `100,000`-candle selective 1m budget (or lack local `1m` coverage).
2. Zero external network calls during historical runs is established via AST source inspection and `ingested_at` provenance rather than live packet capture.
