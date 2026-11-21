# 07 — Preliminary Vectorized Screening Results

**Engine:** `services/research/signal_engine_research/vectorized_screening/` (`authoritative: false`)  
**Dataset:** `extended-crypto-19-v2` Parquet catalog (`304,304` rows, `19` symbols)  
**Cost Assumption:** `20 bps` round-trip (`0`, `10`, `30 bps` sensitivity also recorded)  
**Multiple-Testing Correction:** Bonferroni $\alpha = 0.05 / 6 = 0.008333$

---

## Complete Pre-Screen Matrix (`20` Tested Variants Across `6` Hypothesis Families)

| Hypothesis | Variant | Trades | `N_eff` | Pos Syms | Win Rate | Net PF | Train PF | OOS PF | Avg Net R | Max DD (R) | `10 bps` PF | `30 bps` PF | Decision |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- |
| `MB-LIQUIDITY-01` | `1h_BOTH` | 1,790 | 850 | 7/19 | 39.8% | 0.8553 | 0.8883 | 0.7789 | -0.0905 | 185.4 | 0.9556 | 0.7671 | `REJECTED_PRE_SCREEN` |
| `MB-LIQUIDITY-01` | `1h_LONG` | 828 | 362 | 5/19 | 37.9% | 0.8209 | 0.8697 | 0.7112 | -0.1125 | 113.9 | 0.9145 | 0.7381 | `REJECTED_PRE_SCREEN` |
| `MB-LIQUIDITY-01` | `1h_SHORT` | 1,054 | 556 | 8/19 | 41.6% | 0.9101 | 0.9243 | 0.8763 | -0.0556 | 102.0 | 1.0183 | 0.8155 | `REJECTED_PRE_SCREEN` |
| `MB-LIQUIDITY-01` | `4h_BOTH` | 539 | 306 | 10/19 | 41.4% | 1.0177 | 1.0973 | 0.8469 | +0.0105 | 59.9 | 1.0681 | 0.9700 | `REJECTED_PRE_SCREEN` |
| `MB-LIQUIDITY-02` | `1h_BOTH` | 29 | 25 | 9/19 | 37.9% | 0.7761 | 0.5872 | 1.2683 | -0.1555 | 8.2 | 0.8771 | 0.6853 | `REJECTED_PRE_SCREEN` |
| `MB-LIQUIDITY-02` | `1h_LONG` | 14 | 12 | 4/11 | 28.6% | 0.6078 | 0.4330 | 1.0197 | -0.3102 | 6.3 | 0.6990 | 0.5250 | `REJECTED_PRE_SCREEN` |
| `MB-LIQUIDITY-02` | `1h_SHORT` | 15 | 13 | 6/13 | 46.7% | 0.9815 | 0.9137 | 1.0946 | -0.0112 | 4.9 | 1.0968 | 0.8791 | `REJECTED_PRE_SCREEN` |
| `MB-LIQUIDITY-02` | `4h_BOTH` | 1 | 1 | 0/1 | 0.0% | 0.0000 | 0.0000 | 0.0000 | -1.0335 | 1.0 | 0.0000 | 0.0000 | `REJECTED_PRE_SCREEN` |
| `MB-VOLATILITY-01` | `1h_BOTH` | 548 | 216 | 10/19 | 48.2% | 1.0319 | 1.1259 | 0.8236 | +0.0168 | 43.4 | 1.1523 | 0.9248 | `REJECTED_PRE_SCREEN` |
| **`MB-VOLATILITY-01`** | **`1h_LONG`** | **312** | **87** | **11/19** | **50.6%** | **1.1092** | **0.9849** | **1.4721** | **+0.0525** | **53.1** | **1.2427** | **0.9913** | **`CANDIDATE_FOR_OUTCOME_V3`** |
| `MB-VOLATILITY-01` | `1h_SHORT` | 236 | 135 | 9/19 | 44.9% | 0.9480 | 1.1314 | 0.5659 | -0.0305 | 39.4 | 1.0549 | 0.8522 | `REJECTED_PRE_SCREEN` |
| `MB-VOLATILITY-01` | `4h_BOTH` | 149 | 74 | 6/19 | 40.3% | 0.6469 | 0.7448 | 0.4615 | -0.2128 | 37.1 | 0.6862 | 0.6101 | `REJECTED_PRE_SCREEN` |
| `MB-VOLATILITY-02` | `1h_BOTH` | 534 | 325 | 5/19 | 34.1% | 0.8047 | 0.7807 | 0.8611 | -0.1455 | 91.1 | 0.9017 | 0.7200 | `REJECTED_PRE_SCREEN` |
| `MB-VOLATILITY-02` | `1h_LONG` | 226 | 161 | 7/19 | 36.7% | 0.8897 | 0.8847 | 0.9013 | -0.0805 | 36.8 | 1.0040 | 0.7908 | `REJECTED_PRE_SCREEN` |
| `MB-VOLATILITY-02` | `1h_SHORT` | 308 | 168 | 3/19 | 32.1% | 0.7445 | 0.7002 | 0.8524 | -0.1932 | 74.7 | 0.8297 | 0.6696 | `REJECTED_PRE_SCREEN` |
| **`MB-VOLATILITY-02`** | **`4h_BOTH`** | **152** | **111** | **14/19** | **41.4%** | **1.2322** | **1.2458** | **1.2014** | **+0.1456** | **30.5** | **1.3006** | **1.1688** | **`CANDIDATE_FOR_OUTCOME_V3`** |
| `MB-DERIVATIVES-01` | `1h_LONG` | 153 | 137 | 1/16 | 24.8% | 0.5046 | 0.5050 | 0.5034 | -0.4053 | 62.3 | 0.5635 | 0.4522 | `REJECTED_PRE_SCREEN` |
| `MB-DERIVATIVES-01` | `4h_LONG` | 48 | 48 | 3/14 | 18.8% | 0.3747 | 0.4998 | 0.1295 | -0.5371 | 26.3 | 0.3941 | 0.3564 | `REJECTED_PRE_SCREEN` |
| `MB-CROSSMARKET-01` | `1h_LONG` | 440 | 267 | 8/18 | 34.8% | 0.8513 | 0.8268 | 0.9107 | -0.1068 | 55.3 | 0.9370 | 0.7749 | `REJECTED_PRE_SCREEN` |
| `MB-CROSSMARKET-01` | `4h_LONG` | 128 | 99 | 7/18 | 33.6% | 0.9154 | 1.0152 | 0.7171 | -0.0590 | 18.2 | 0.9551 | 0.8777 | `REJECTED_PRE_SCREEN` |

**Surviving Candidates for Authoritative `outcome-v3`:** `2` (`MB-VOLATILITY-01:1h_LONG` and `MB-VOLATILITY-02:4h_BOTH`).
