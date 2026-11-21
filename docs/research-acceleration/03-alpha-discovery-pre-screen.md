# Phase 4: Pre-Registered Alpha Discovery Pre-Screen

## Vectorized vs Pure-Python Benchmark
- **Parquet Catalog Load (`304,304` rows):** `0.4144s`
- **1h Partition (`166,421` bars) Vectorized Screening vs Python Loop:** `0.8470s` vs `2.6203s` (**3.09x speedup**, including full forward-window NumPy outcome evaluation).

## External Data Audit: Binance USD-M Historical Funding Rates
- **Endpoint:** Public `/fapi/v1/fundingRate` (0 Twelve Data credits spent).
- **Coverage:** `19/19` symbols at `>= 80%` coverage (`sufficientData = true`).

## Non-Authoritative Pre-Screen Results (`20 bps` cost, Bonferroni $\alpha = 0.016667$)

| Hypothesis | Variant | Trades | Symbols | Win Rate | PF | Avg Net R | Max DD (R) | Train PF | OOS PF | Cluster Mean R (95% CI) | Decision |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- | --- |
| `HYP-LIQUIDITY-SWEEP-REVERSAL` | `1h_BOTH` | 3,474 | 19 | 37.65% | 0.8498 | -0.1082 | 439.78 | 0.8520 | 0.8445 | -0.1080 `[-0.179, -0.037]` | `REJECTED_PRE_SCREEN` |
| `HYP-LIQUIDITY-SWEEP-REVERSAL` | `1h_LONG` | 1,986 | 19 | 34.29% | 0.7313 | -0.2029 | 453.83 | 0.7418 | 0.7063 | -0.1881 `[-0.2856, -0.0907]` | `REJECTED_PRE_SCREEN` |
| `HYP-LIQUIDITY-SWEEP-REVERSAL` | `1h_SHORT` | 1,736 | 19 | 40.78% | 0.9631 | -0.0255 | 209.59 | 0.9296 | 1.0435 | -0.0547 `[-0.149, 0.0395]` | `REJECTED_PRE_SCREEN` (audited via `outcome-v3`) |
| `HYP-LIQUIDITY-SWEEP-REVERSAL` | `4h_BOTH` | 937 | 19 | 38.10% | 0.9757 | -0.0159 | 92.82 | 1.0154 | 0.8857 | -0.0306 `[-0.1568, 0.0957]` | `REJECTED_PRE_SCREEN` |
| `HYP-VOLATILITY-COMPRESSION-EXPANSION` | `1h_BOTH` | 1,655 | 19 | 32.75% | 0.8031 | -0.1555 | 267.41 | 0.7859 | 0.8432 | -0.1263 `[-0.2319, -0.0206]` | `REJECTED_PRE_SCREEN` |
| `HYP-VOLATILITY-COMPRESSION-EXPANSION` | `1h_LONG` | 754 | 19 | 33.69% | 0.8273 | -0.1368 | 106.92 | 0.8144 | 0.8569 | -0.1092 `[-0.2537, 0.0354]` | `REJECTED_PRE_SCREEN` |
| `HYP-VOLATILITY-COMPRESSION-EXPANSION` | `1h_SHORT` | 952 | 19 | 32.04% | 0.7855 | -0.1696 | 210.20 | 0.7588 | 0.8485 | -0.2229 `[-0.3646, -0.0811]` | `REJECTED_PRE_SCREEN` |
| `HYP-VOLATILITY-COMPRESSION-EXPANSION` | `4h_BOTH` | 518 | 19 | 25.48% | 0.6342 | -0.2936 | 176.86 | 0.5862 | 0.7547 | -0.2610 `[-0.4218, -0.1002]` | `REJECTED_PRE_SCREEN` |
| `HYP-FUNDING-PRICE-CONFIRMATION` | `1h_BOTH` / `1h_LONG` | 62 | 7 | 40.32% | 0.9681 | -0.0228 | 14.07 | 0.9534 | 1.0005 | -0.0248 `[-0.3966, 0.3469]` | `REJECTED_PRE_SCREEN` |
| `HYP-FUNDING-PRICE-CONFIRMATION` | `1h_SHORT` | 0 | 0 | 0.00% | 0.0000 | 0.0000 | 0.00 | 0.0000 | 0.0000 | `n/a` | `INSUFFICIENT_SAMPLE` |
| `HYP-FUNDING-PRICE-CONFIRMATION` | `4h_BOTH` | 25 | 8 | 40.00% | 1.0926 | +0.0591 | 6.65 | 1.4574 | 0.5670 | +0.1560 `[-0.4455, 0.7575]` | `REJECTED_PRE_SCREEN` (OOS `8` trades, PF `0.567`) |

**Surviving Candidates:** `0`.
