# Rolling Walk-Forward Validation Report (Stage 3)

**Date:** 2026-11-20  
**Module:** [rolling-walk-forward.ts](file:///home/deploy/Signal-engine/packages/core/src/rolling-walk-forward.ts) (`runRollingWalkForward`)  
**Dataset:** `extended_crypto_19_dataset_v2.json` (`304,304` candles, `365` days `1h`, SHA-256 `b1aaea032388c82baafb9759247f5e42e878f4be77cbdcbd0b6f1127931459c6`)  
**Cost Model:** `cost-v2-20bps`, `24h` embargo, boundary-spanning trade purging & event-key separation enabled.

---

## 1. Rolling Walk-Forward Results (`180d/30d/30d` & `90d/30d/30d`, `20 bps`)

| Candidate | `180d/30d/30d` Folds / Pos % / Med PF / Worst PF | `90d/30d/30d` Folds / Pos % / Med PF / Worst PF | Walk-Forward Gate (`>= 50%` Pos) |
|---|---|---|---|
| `EMA-1H-BASE-365D` | `4` / `0.00%` / `0.9173` / `0.5558` | `7` / `14.29%` / `0.9136` / `0.5558` | **FAIL** |
| `EMA-1H-SHORT-365D` | `4` / `25.00%` / `0.6945` / `0.4914` | `7` / `28.57%` / `0.7512` / `0.4914` | **FAIL** |
| `EMA-1H-LOWVOL-365D` | `4` / `25.00%` / `0.7756` / `0.6909` | `7` / `28.57%` / `0.7819` / `0.4192` | **FAIL** |
| `HYP-EMA-1H-SHORT-LOWVOL-365D` | `4` / `25.00%` / `0.6000` / `0.1955` | `7` / `28.57%` / `0.6619` / `0.1955` | **FAIL** |
| `HYP-EMA-1H-SHORT-LOWVOL-STRUCT-365D` | `4` / `25.00%` / `0.4488` / `0.0000` | `7` / `42.86%` / `0.7298` / `0.0000` | **FAIL** |
| `EMA-4H-BASE-365D` | `4` / `25.00%` / `0.7672` / `0.4669` | `7` / `14.29%` / `0.4669` / `0.0190` | **FAIL** |
| `RBR-ALL-365D` | `5` / `60.00%` / `1.4797` / `0.2047` | `8` / `50.00%` / `0.9914` / `0.2047` | **PASS** (but overall PF `0.8718 < 1.0`) |

**Key Finding:** None of the `ema-trend-pullback` variants achieve `>= 50%` positive rolling out-of-sample folds across 365 days (`14.29%–42.86%`).
