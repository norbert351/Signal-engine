# 02 — Causal Integrity and Dataset Manifest

## 1. Strict Causal Timeframe Aggregation
- `buildCausalTimeframeCandles` ([htf-alpha-engine.ts](file:///home/deploy/Signal-engine/packages/core/src/htf-alpha-engine.ts#L204-L237)) constructs `4h` and `1d` candles strictly from finalized `1h` bars with `closeTime <= asOfCloseTime`, emitting a higher-timeframe bucket **only** when all constituent `1h` bars (`4` for `4h`, `24` for `1d`) are present and `bucketClose <= asOfCloseTime`.
- Unit-tested in [htf-alpha-engine.spec.ts](file:///home/deploy/Signal-engine/packages/core/src/htf-alpha-engine.spec.ts) (`3/3` passed).
- Outcomes are simulated chronologically on `1h` subsequent candles via `outcome-v3` (`simulateTradeOutcome`).

## 2. Dataset & Reproducibility Manifest
- **Dataset:** `extended_crypto_19_dataset_v2.json` (`SHA-256: b1aaea032388c82baafb9759247f5e42e878f4be77cbdcbd0b6f1127931459c6`)
- **Evaluated Scope:** `19` active Binance USD-M symbols (`TONUSDT` excluded), `38,133` post-warmup `4h` symbol-bars (`2025-11-20T23:00:00.000Z` – `2026-11-20T21:59:59.999Z`).
- **Partitions:** `IN_SAMPLE` (first 50%), `VALIDATION` (next 25%), `UNTOUCHED_OOS` (final 25%); Rolling Walk-Forward (`90d` train / `45d` val / `45d` test / `30d` step / `24h` embargo).
- **Script & Artifact:** [run_htf_alpha_research.mjs](file:///home/deploy/Signal-engine/scripts/run_htf_alpha_research.mjs), [htf_research_results.json](file:///home/deploy/Signal-engine/artifacts/cost-aware-higher-timeframe-alpha/htf_research_results.json).
