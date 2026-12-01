# 21. Final Independent Sign-Off Report

## 1. Final Verdict: `COMPLETE WITH LIMITATIONS`

Independent code-level and evidence-level verification confirms that the historical evidence pipeline on branch `research/historical-evidence-independent-audit` (parent `f58e042548befb87862f8d3bc2e7beb2fb6c461b`) is reproducible, causally sound, budget-enforced, and safe, with explicit limitations documented below.

## 2. Repository & Commit Verification

- **Branch**: `research/historical-evidence-independent-audit`
- **Parent Commit**: `f58e042548befb87862f8d3bc2e7beb2fb6c461b`
- **Prior Programme Commits Verified**:
  - `4b4c189506b8826739d9894654842b34ca180613`
  - `8d7dceada46ac8da33093d2f273743898558c110`
  - `b153ccd67a120ff923bc3b83a28a2a8afbdecfd2`
  - `7ea905a1ee975c6d6a43d7355d12cf301e03286e`

## 3. Independent Audit Results (A–F)

- **Audit A (Archive)**: Independent shell verification (`sha256sum`, `zstd -dc | sha256sum`, `zstd -dc | wc -l`) confirmed `snap-46d5ca6a3d242516` (`1,979,192` rows, decompressed SHA-256 `e27da445582d0b54bc988f37fa7f2e115145f6f36fdba3f0b45d54dffa5e7501`, compressed SHA-256 `721b2a18f0bcd5be69bbd40e2a043d77a026911b4787394743b0a6298bad4917`). `5/5` controlled snapshots, `3/3` restorations, and `8/8` corruption scenarios reproduced (`audit_archive.py`).
- **Audit B (Excursion)**: Standalone `scripts/verify_excursion_signoff.py` independently verified `135/135` trades as `EXACT` (`0` mismatches vs. `independent_excursion_all_135.json`, `0` parent mismatches, `0` resolving-bar causality violations).
- **Audit C (Retrieval Budget)**: Reconciled `643,480` (`binance_usdm_backfill`) + `150,632` (`binance_usdm` at `07:51 UTC`) = `794,112` local `1m` rows (`+57` live rows ingested between `07:50` and `07:51 UTC`). Confirmed `0` new `1m` rows ingested by the preservation programme, `+305` prior overrun remediated in `8d7dcea`, and cumulative budget cap enforced (`6` Python unit tests).
- **Audit D (Bootstrap)**: `scripts/verify_bootstrap_signoff.py` confirmed `6/6` PCG32 reference vector match, `21/21` TS/Python parity, `1k..25k` iteration convergence (`0.000007` max bound diff at `1k`, `0.000000` at `5k/10k` vs `25k`), and `2.052x` SE inflation under moving-block vs. i.i.d. bootstrap on AR(1) data.
- **Audit E (Historical Replay)**: Standalone archive-only `scripts/verify_replay_signoff.py` reproduced all `3` core tracks matching `historical_replay_expansion.json` (`12/12` `FULLY_REPRODUCIBLE`).
- **Audit F (Effective Runtime Safety)**: Verified `EXP-08` (`RUNNING`, `b62f70677f206c08`), `EXP-09` (`RUNNING`, `f97254aabcaeb0b8`), `EXP-10` (`OWNER_APPROVED`, `started_at=NULL`, `6c454019d7daddf2`, `0` crons, `EXP10_ENABLED` unset), all `6` `strategy_configs` (`enabled=false, approved=false`), all `6` `strategy_evaluation_registry` (`enabled=false, approved=false`), all `3` `event_strategy_configs` (`enabled=false`), `TONUSDT` (`enabled=false, available=false`), and literal `false` for `tradingExecution`, `autoPromotionAllowed`, and `autoRetrainAllowed`. Clarified that `bot_runtime_state.telegram_signal_delivery` has `paused=false` in DB while live strategy signal dispatch remains blocked by `0` enabled strategies and `telegram_dispatch_not_authorized`.

## 4. Full Regression (`task-2073`)

- `pnpm -r build`: `5` workspace projects built (`0` errors)
- `@signal-engine/core`: `35` files, `190` passed (`0` failed)
- `@signal-engine/api`: `6` files, `38` passed (`0` failed)
- `@signal-engine/worker`: `9` files, `59` passed (`0` failed)
- Python `unittest`: `26` tests in `0.435s`, `OK`
- **Total**: `313` passed, `0` failed, `0` skipped.

## 5. Remaining Limitations

1. `39,312` `BOUNDED` and `16` `AMBIGUOUS` trades remain outside the single-batch `100,000`-candle selective 1m budget (or lack local `1m` coverage).
2. Zero historical external network calls is supported by AST source inspection and `ingested_at` provenance rather than live packet capture.
3. `bot_runtime_state.telegram_signal_delivery` is `paused=false` in staging DB (relying on `0` enabled strategies and authorization checks rather than DB pause flag).
