# 01 — Research Baseline and Data Audit

**Date:** 2026-11-21  
**Branch:** `research/advanced-market-behaviour-alpha` (branched from `feat/integrated-research-baseline` at `92e4094`)  
**Status:** Baseline Verified — Read-Only Intelligence Mode (`tradingExecution=false`)

---

## 1. Repository & Safety Baseline

| Check | Result |
| --- | --- |
| Base Branch & Commit | `feat/integrated-research-baseline` @ `92e4094` |
| Working Tree Before Branching | Clean (`nothing to commit`) |
| `tradingExecution` | `false` (`TRADING_EXECUTION` unset / disabled) |
| `strategy_configs` (staging DB) | `6` total, `0` enabled, `0` approved |
| `shadow_signal_evaluations` (staging DB) | `37` preserved |
| `TONUSDT` | Disabled / unavailable (`19` active symbols only) |
| `.env.staging` | Unmodified; no secrets printed |
| Twelve Data Credits Consumed | `0` |

### Baseline Regression Suites Verified
- `@signal-engine/core` (`pnpm --filter @signal-engine/core test`): **101 passed, 0 failed** (19 test files, including `validation-parity.test.ts` and `risk-outcome-portfolio.spec.ts`).
- `services/research` (`pytest -q`): **68 passed, 0 failed** (including Parquet catalog, vectorized screening, validation parity, and `job_runner` resource tests).

---

## 2. Historical OHLCV Catalog Audit

**Immutable Source Dataset:** `extended_crypto_19_dataset_v2.json`  
**SHA-256:** `b1aaea032388c82baafb9759247f5e42e878f4be77cbdcbd0b6f1127931459c6` (verified unmodified)  
**Parquet Catalog:** `dataset_version=extended-crypto-19-v2` (`76` Hive partitions, `snappy` compression, `304,304` total rows, `0` nulls).

### Active Universe (19 Binance USD-M Perpetuals)
`ADAUSDT`, `APTUSDT`, `ARBUSDT`, `AVAXUSDT`, `BCHUSDT`, `BNBUSDT`, `BTCUSDT`, `DOGEUSDT`, `DOTUSDT`, `ETHUSDT`, `LINKUSDT`, `LTCUSDT`, `NEARUSDT`, `OPUSDT`, `SOLUSDT`, `SUIUSDT`, `TRXUSDT`, `UNIUSDT`, `XRPUSDT`.

### Timeframe Coverage

| Timeframe | Total Rows | Rows / Symbol | Date Range (UTC) | Primary Role |
| --- | ---: | ---: | --- | --- |
| `15m` | 82,061 | 4,319 | `2026-10-06 22:45` .. `2026-11-20 22:29` | LTF intrabar collision resolution in `outcome-v3` |
| `1h` | 166,421 | 8,759 | `2025-11-20 23:00` .. `2026-11-20 21:59` | Primary alpha discovery & walk-forward (`365` days) |
| `4h` | 47,861 | 2,519 | `2025-09-27 00:00` .. `2026-11-20 19:59` | Higher-timeframe diagnostic (`419` days) |
| `1d` | 7,961 | 419 | `2025-09-27 00:00` .. `2026-11-19 23:59` | Macro context (`419` days) |

---

## 3. Exploratory Market-Behaviour Diagnostics (No Strategy PnL)

Before registering new hypotheses, we audited the underlying return, correlation, and funding distributions across the `166,421` `1h` bars:

1. **1h Return Distribution (bps across 19 symbols):**
   - Mean: `-0.55 bps/hr` (net bearish/corrective 12-month sample), Std: `78.15 bps/hr`
   - Percentiles: `1% = -221.9 bps`, `5% = -114.2 bps`, `25% = -32.6 bps`, `50% = 0.0 bps`, `75% = +30.9 bps`, `95% = +113.0 bps`, `99% = +231.0 bps`.
2. **Cross-Symbol Correlation to `BTCUSDT` (`1h` returns):**
   - Median Pearson $r = 0.733$ (range `[0.290, 0.892]`).
   - Implication: Market-wide triggers fire synchronously across altcoins, inflating raw trade counts; portfolio concurrency limits, `N_eff`, and cluster bootstrap are mandatory.

---

## 4. Derivatives Public Data Audit (Binance USD-M FAPI)

| Dataset | Provider & Endpoint | Coverage & Depth | Quality / Usability |
| --- | --- | --- | --- |
| Historical Funding Rates | `binance_usdm_public_fapi` `/fapi/v1/fundingRate` | `19/19` symbols, `23,940` 8h observations (`100.08%` of catalog span `2025-09-27`..`2026-11-20`), cached in `binance_funding_cache.json` (`93c05bb9...`) | **SUFFICIENT** — Skewed distribution: median `+0.26 bps`, `90%–99%` clamped at `+1.00 bps`, `1% = -5.06 bps`, `5% = -1.87 bps`. Only `4` obs `>= +4 bps` vs `357` obs `<= -4 bps`. |
| Open Interest History | `binance_usdm_public_fapi` `/futures/data/openInterestHist` | `31` daily bars (`2026-10-22` .. `2026-11-21`) | **INSUFFICIENT_DATA** — Binance retains only ~30 days (~7% of catalog span); cannot support 90d/30d/30d walk-forward. |
| Taker / Global L/S Ratios | `binance_usdm_public_fapi` `/futures/data/takerlongshortRatio`, `globalLongShortAccountRatio` | `31` daily bars (`2026-10-21` .. `2026-11-21`) | **INSUFFICIENT_DATA** — Same 30-day Binance retention limit. |
| Liquidation Force Orders | `binance_usdm_public_fapi` `/fapi/v1/allForceOrders` | `HTTP 404 Not Found` | **INSUFFICIENT_DATA** — Public historical liquidation stream unavailable; never fabricated from OHLCV. |
