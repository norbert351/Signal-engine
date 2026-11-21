# 03 — Screening, Backtest, and Transaction-Cost Analysis (`cost-v2-20bps`)

## 1. All 12 Hypotheses (`cost-v2-20bps`, Portfolio-Sized `outcome-v3`)

| Hypothesis ID | Raw | Accepted | Gross R | Cost Drag (R) | Net R | Overall PF | OOS Trades | OOS PF | Max DD (%) | Status |
| :--- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | :--- |
| `HTF-A1-TREND-PULLBACK-LONG` | 2,248 | 332 | +0.0354 | 0.1023 | -0.0669 | 0.9013 | 112 | 0.7718 | 29.88% | `FAILED` |
| `HTF-A2-TREND-PULLBACK-SHORT` | 4,737 | 433 | **+0.1141** | **0.0500** | **+0.0641** | **1.1085** | 89 | **1.8777** | 35.50% | **`RESEARCH_CANDIDATE`** |
| `HTF-A3-DEEP-STRUCTURAL-RECLAIM` | 7,297 | 534 | +0.0036 | 0.0566 | -0.0530 | 0.9152 | 147 | 1.1883 | 52.05% | `FAILED` |
| `HTF-B1-RANGE-BREAKOUT-RETEST` | 1,219 | 356 | +0.0393 | 0.0452 | -0.0059 | 0.9897 | 97 | 1.1880 | 36.30% | `FAILED` |
| `HTF-B2-DIRECT-COMPRESSION-BO` | 877 | 485 | -0.0667 | 0.0714 | -0.1381 | 0.8047 | 143 | 0.7289 | 63.52% | `DEGRADED` |
| `HTF-B3-1D-ALIGNED-BO-RETEST` | 912 | 277 | +0.0281 | 0.0417 | -0.0136 | 0.9743 | 75 | 1.2352 | 28.31% | `FAILED` |
| `HTF-C1-TREND-ALIGNED-SR-REV` | 1,406 | 538 | **+0.0758** | 0.0712 | **+0.0046** | **1.0072** | 153 | **1.2442** | 40.90% | **`RESEARCH_CANDIDATE`** |
| `HTF-C2-COUNTERTREND-SR-EXTREME` | 87 | 76 | +0.0111 | 0.0750 | -0.0639 | 0.9024 | 25 | 0.1467 | 16.22% | `INSUFFICIENT_SAMPLE` |
| `HTF-C3-DAILY-LEVEL-REJECTION` | 1,023 | 415 | -0.1049 | 0.0633 | -0.1682 | 0.7542 | 117 | 0.4599 | 47.21% | `DEGRADED` |
| `HTF-D1-SWEEP-RECLAIM-DISPLACE` | 136 | 115 | -0.0764 | 0.0710 | -0.1474 | 0.7810 | 37 | 0.9015 | 15.73% | `DEGRADED` |
| `HTF-D2-MAJOR-POOL-SWEEP-1D` | 25 | 25 | +0.2893 | 0.0873 | +0.2020 | 1.3762 | 9 | 1.2388 | 4.85% | `INSUFFICIENT_SAMPLE` |
| `HTF-D3-SWEEP-EXHAUSTION-CONTRA` | 79 | 67 | -0.2399 | 0.0675 | -0.3074 | 0.5671 | 21 | 0.2356 | 14.60% | `INSUFFICIENT_SAMPLE` |

---

## 2. Transaction-Cost Sensitivity on Top Candidates (Overall PF / OOS PF)

| Hypothesis ID | `0 bps` | `10 bps` | `20 bps` | `30 bps` | `50 bps` | `cost-v2-tiered` |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: |
| `HTF-A2-TREND-PULLBACK-SHORT` | 1.2006 / 2.0728 | 1.1371 / 1.9385 | **1.1085 / 1.8777** | 1.0644 / 1.7898 | 0.9680 / 1.6040 | 1.0881 / 1.8338 |
| `HTF-C1-TREND-ALIGNED-SR-REV` | 1.1437 / 1.4012 | 1.0616 / 1.3211 | **1.0072 / 1.2442** | 0.9532 / 1.1745 | 0.8529 / 1.0505 | 0.9894 / 1.2227 |
| `HTF-B1-RANGE-BREAKOUT-RETEST` | 1.0728 / 1.2770 | 1.0273 / 1.2289 | 0.9897 / 1.1880 | 0.9515 / 1.1462 | 0.8782 / 1.0662 | 0.9763 / 1.1710 |

`HTF-A2-TREND-PULLBACK-SHORT` survives `10 bps`, `20 bps`, `30 bps`, and `cost-v2-tiered` (`PF > 1.0`), breaking below `1.0` only under stressed `50 bps` (`0.9680`).
