# 02 — Causal Integrity, Dataset Coverage, and Reproducibility Manifest

## 1. Causal Integrity Guarantees

1. **Completed-Candle Enforcement:** `evaluateMultiStrategyAlphaAtBar` filters `candles1h.filter(c => c.complete)` before any indicator or structure calculation.
2. **Causal 4h Aggregation (`buildCausal4hCandles`):** Aggregates `1h` candles into `4h` buckets **only** when all 4 constituent `1h` candles are complete and `bucketClose <= asOfCloseTime`. Zero future `1h` bars can leak into `4h` EMA or bias checks.
3. **Chronological Validation & Walk-Forward Splits:** `IN_SAMPLE` (first 50%), `VALIDATION` (next 25%), and `UNTOUCHED_OOS` (final 25%) are strictly chronological.
4. **No Parameter Fitting:** All five strategy parameter sets were pre-registered prior to running [run_multi_strategy_alpha_research.mjs](file:///home/deploy/Signal-engine/scripts/run_multi_strategy_alpha_research.mjs); no parameters were tuned or selected after inspecting test results.
5. **Event Deduplication:** Each signal generates a deterministic `eventKey` (`strategyId|symbol|1h|direction|closeTime`) and `signalKey` (`strategyId|version|symbol|closeTime`).

---

## 2. Dataset & Reproducibility Manifest

- **Dataset:** `extended_crypto_19_dataset_v2.json`
- **SHA-256:** `b1aaea032388c82baafb9759247f5e42e878f4be77cbdcbd0b6f1127931459c6`
- **Universe:** `19` active Binance USD-M perpetuals (`TONUSDT` excluded)
- **Window:** `2025-11-20T23:00:00.000Z` to `2026-11-20T21:59:59.999Z` (`8,759` 1h bars/symbol; `162,298` post-warmup evaluated symbol-bars; `15m` LTF bars included where available for `outcome-v3`)
- **Validation Script:** [run_multi_strategy_alpha_research.mjs](file:///home/deploy/Signal-engine/scripts/run_multi_strategy_alpha_research.mjs)
- **Validation Artifact:** [research_validation.json](file:///home/deploy/Signal-engine/artifacts/multi-strategy-alpha/research_validation.json)
- **Independent EXP-08 State:** `EXP-08-FORWARD-SHADOW-V1` remained `RUNNING` (`b62f70677f206c08`, `started_at = 2026-11-21 08:09:40.278+00`, `forward_signals = 0`).
