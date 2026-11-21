# Signal Engine: Research Acceleration & Focused Alpha Discovery — Final Report

**Branch:** `feat/research-acceleration-alpha-discovery`
**Dataset:** `extended_crypto_19_dataset_v2.json` (`304,304` candles, `19` symbols × `4` timeframes, SHA-256 `b1aaea032388c82baafb9759247f5e42e878f4be77cbdcbd0b6f1127931459c6`)

---

## 1. Executive Decision
- **Research Infrastructure:** Delivered and verified (partitioned Parquet catalog, vectorized NumPy/Pandas pre-screener, and exact Python/TypeScript validation parity).
- **Alpha Discovery Outcome:** **0 of 3** pre-registered orthogonal hypotheses survived pre-screening (`HYP-LIQUIDITY-SWEEP-REVERSAL`, `HYP-VOLATILITY-COMPRESSION-EXPANSION`, `HYP-FUNDING-PRICE-CONFIRMATION`). Authoritative TypeScript `outcome-v3` validation of the closest near-miss (`HYP-LIQUIDITY-SWEEP-REVERSAL:1h_SHORT`, `1,736` signals) independently confirmed `status = "FAILED"` (Full PF `0.9125`, OOS PF `1.0202`, Max Drawdown `86.52%`, `3/8` positive rolling WF folds).
- **Deployment / Strategy Decision:** **Do not promote or enable any strategy.** Continue holding `0/6` original strategies enabled/approved and `tradingExecution = false`.

---

## 2. Phase Deliverables & Quantitative Results

### Phase 1: Reproducible Parquet Historical Research Catalog
- **Files:** [catalog.py](file:///home/deploy/Signal-engine/services/research/signal_engine_research/catalog.py), [export_parquet_catalog.py](file:///home/deploy/Signal-engine/services/research/scripts/export_parquet_catalog.py), [01-parquet-catalog-benchmark.md](file:///home/deploy/Signal-engine/docs/research-acceleration/01-parquet-catalog-benchmark.md)
- **Catalog:** `76` Hive partitions (`dataset_version=extended-crypto-19-v2/symbol=<SYM>/timeframe=<TF>/part-0.parquet`), `snappy` compression, `13,435,252` bytes vs `49,031,694` bytes JSON (**3.65x disk reduction**), `roundtrip.valid = true` (`304,304` rows, `0` nulls).
- **5-Trial Benchmark:** Full load `1.0600s` vs `12.6845s` (**11.97x speedup**, peak RAM `35.83 MB` vs `219.83 MB`); filtered `BTCUSDT 1h` `0.0818s` (**155.07x**); projected `close` `0.0140s` (**906.04x**).

### Phase 2: Vectorized NumPy/Pandas Hypothesis Pre-Screener
- **Files:** [vectorized_screening](file:///home/deploy/Signal-engine/services/research/signal_engine_research/vectorized_screening/__init__.py), [test_vectorized_screening.py](file:///home/deploy/Signal-engine/services/research/tests/test_vectorized_screening.py)
- **Causal Guarantees:** Strictly trailing features (`shift(1)` on rolling swing highs/lows, causal EMA/ATR/BB/percentile/volume z-score) verified against prefix truncation with `1e-12` tolerance. All outputs explicitly tagged `authoritative: false`.
- **Speed:** `0.8470s` vectorized vs `2.6203s` pure-Python loop on `166,421` `1h` bars (**3.09x** speedup including full NumPy forward-window outcome simulation).

### Phase 3: Python/TypeScript Validation Parity
- **Files:** [validation.py](file:///home/deploy/Signal-engine/services/research/signal_engine_research/validation.py), [validation-fixtures.json](file:///home/deploy/Signal-engine/tests/parity/validation-fixtures.json), [validation-parity.test.ts](file:///home/deploy/Signal-engine/packages/core/src/validation-parity.test.ts), [test_validation_parity.py](file:///home/deploy/Signal-engine/services/research/tests/test_validation_parity.py)
- **Parity Verified:** Exact match across `5` rolling walk-forward folds (`24h` embargo, boundary exit purging, `seenEvents` deduplication) and `analyzeTradeDependence` (`N_eff = 120`, cluster CI95, Bonferroni $\alpha = 0.016667$).

### Phase 4: Pre-Registered Alpha Discovery (Bonferroni $\alpha = 0.016667$)
- **Files:** [02-hypothesis-registry.md](file:///home/deploy/Signal-engine/docs/research-acceleration/02-hypothesis-registry.md), [03-alpha-discovery-pre-screen.md](file:///home/deploy/Signal-engine/docs/research-acceleration/03-alpha-discovery-pre-screen.md), [run_alpha_discovery.py](file:///home/deploy/Signal-engine/services/research/scripts/run_alpha_discovery.py)
- **External Data Audit:** Public Binance USD-M `/fapi/v1/fundingRate` covered `19/19` symbols at `>= 80%` (`sufficientData = true`, `0` Twelve Data credits spent).
- **Pre-Screen Summary (`20 bps` cost):**
  - `HYP-LIQUIDITY-SWEEP-REVERSAL`: `1h_BOTH` PF `0.8498` (`3,474` trades), `1h_LONG` PF `0.7313` (`1,986` trades), `1h_SHORT` PF `0.9631` (`1,736` trades, OOS PF `1.0435`), `4h_BOTH` PF `0.9757` (`937` trades, OOS PF `0.8857`).
  - `HYP-VOLATILITY-COMPRESSION-EXPANSION`: `1h_BOTH` PF `0.8031` (`1,655` trades), `1h_LONG` PF `0.8273` (`754` trades), `1h_SHORT` PF `0.7855` (`952` trades), `4h_BOTH` PF `0.6342` (`518` trades).
  - `HYP-FUNDING-PRICE-CONFIRMATION`: `1h_LONG` PF `0.9681` (`62` trades, `7` symbols), `1h_SHORT` `0` trades, `4h_BOTH` PF `1.0926` (`25` trades, OOS `8` trades PF `0.5670`).

### Phase 5 & 6: Authoritative TypeScript `outcome-v3` Validation
- **Script:** [validate-alpha-candidate-v3.mjs](file:///home/deploy/Signal-engine/scripts/validate-alpha-candidate-v3.mjs)
- **Audited Candidate:** `HYP-LIQUIDITY-SWEEP-REVERSAL:1h_SHORT` (`1,736` signals, `15m` LTF collision resolution, `cost-v2-20bps`, portfolio max `5` concurrent, `1` per symbol, `2`-loss `12h` cooldown):
  - **Accepted Positions:** `1,358` full (`412` OOS)
  - **Full PF / Avg Net R / Max DD:** `0.9125` / `-0.0630R` / `86.5207%` (compounded `-62.98%`)
  - **OOS PF / Avg Net R / Max DD:** `1.0202` / `+0.0140R` / `61.7383%`
  - **Rolling Walk-Forward:** `3/8` positive folds (`37.5%`), median test PF `0.8863`, worst test PF `0.6712`
  - **Dependence Analysis:** `N_eff = 796` (`708` clusters), clusterMeanNetR `-0.0445R` (95% CI `[-0.139, 0.05]`), `statisticallySignificantAfterMultipleTesting = false`
  - **Qualification Verdict:** `FAILED` (`autoApproveAllowed = false`).

---

## 3. Safety & Integrity Invariants
- `tradingExecution`: `false`
- `strategy_configs`: `0` enabled, `0` approved
- `shadow_signal_evaluations`: `37` preserved
- Protected datasets (`full_crypto_19_dataset.json`, `extended_crypto_19_dataset_v2.json`): unmodified, SHA-256 verified
- Twelve Data credits spent: `0`
