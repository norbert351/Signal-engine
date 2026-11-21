# 04 — Derivatives Positioning and Funding Research (`MB-DERIVATIVES`)

**Scope:** Research Area C (C1–C3) using Binance USD-M public historical endpoints (`0` paid APIs, `0` Twelve Data credits).

---

## 1. Derivatives Data Availability & Quality Audit

| Dataset | Endpoint | Depth & Coverage | Quality Assessment |
| --- | --- | --- | --- |
| Historical Funding Rate | `/fapi/v1/fundingRate` | `19/19` symbols, `23,940` 8h intervals (`100.08%` of `2025-09-27`..`2026-11-20`) | **SUFFICIENT** (`binance_funding_cache.json`, SHA-256 `93c05bb9...`). Strongly left-skewed: median `+0.26 bps`, `90%–99%` clamped at `+1.00 bps`, `5% = -1.87 bps`, `1% = -5.06 bps`. |
| Open Interest History | `/futures/data/openInterestHist` | `31` daily bars (`2026-10-22`..`2026-11-21`) | **`INSUFFICIENT_DATA`** — Binance public API retains only ~30 days (~7% of catalog window). |
| Taker / Global L/S Ratios | `/futures/data/takerlongshortRatio`, `globalLongShortAccountRatio` | `31` daily bars (`2026-10-21`..`2026-11-21`) | **`INSUFFICIENT_DATA`** — Same ~30-day Binance retention limit. |
| Liquidation Force Orders | `/fapi/v1/allForceOrders` | `HTTP 404 Not Found` | **`INSUFFICIENT_DATA`** — Historical public liquidation feed unavailable; never fabricated from OHLCV. |

---

## 2. Hypothesis Results

### `MB-DERIVATIVES-01` — Relative Negative Funding Extreme & Reclaim (C1)
- **Rationale:** Because Binance USD-M positive funding is clamped near `+1.00 bps` (`4/23,940` observations `>= +4 bps`), relative negative funding extremes (`fr_z90 <= -2.0` and `fr_mean3 <= -1 bps`) combined with `EMA(20)` reclaim + `RSI(14) > 45` were tested as a `LONG` short-covering setup.
- **Pre-Screen Results (`20 bps` cost, non-authoritative):**

| Variant | Trades | Symbols (`+` / Total) | Win Rate | PF | Train PF | OOS PF | Avg Net R | Max DD (R) | `N_eff` | Decision |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- |
| `1h_LONG` | 153 | 1 / 16 | 24.8% | 0.5046 | 0.5050 | 0.5034 | -0.4053 | 62.3 | 137 | `REJECTED_PRE_SCREEN` |
| `4h_LONG` | 48 | 3 / 14 | 18.8% | 0.3747 | 0.4998 | 0.1295 | -0.5371 | 26.3 | 48 | `REJECTED_PRE_SCREEN` |

- **Cost Sensitivity (`1h_LONG`):** `0 bps` PF `0.6305`, `10 bps` PF `0.5635`, `20 bps` PF `0.5046`, `30 bps` PF `0.4522`.
- **Mechanism Conclusion:** **Strongly rejected.** Persistent negative funding in crypto perpetuals reflects sustained structural hedging/selling pressure during bear/corrective regimes; brief `EMA(20)` reclaims are bull traps (`24.8%` win rate, `1/16` positive symbols).

### `MB-DERIVATIVES-02` (Open Interest) & `MB-DERIVATIVES-03` (Liquidations)
- **Final Status:** **`INSUFFICIENT_DATA`**. Without multi-month historical OI or verified liquidation feeds, these mechanisms cannot be validated on Binance public data without fabricating observations.
