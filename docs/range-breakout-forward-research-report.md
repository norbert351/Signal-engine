# Range Breakout Retest Forward Research Report (Stage 9)

**Date:** 2026-11-20  
**Dataset:** `extended_crypto_19_dataset_v2.json` (`304,304` candles, `365` days, `20 bps`)

---

## 1. 365-Day Evaluation (`370` Independent Trades)

Expanding historical coverage from `62` days (`89` trades) to `365` days yields **`370` independent canonical trades** (`N_eff = 232`):
- **Cost Sensitivity:** `PF 0.9235` (`10 bps`), `PF 0.8718` (`20 bps`, `avgNetR -0.0903R`, `Max DD 44.23%`), `PF 0.8232` (`30 bps`), `PF 0.7353` (`50 bps`).
- **OOS (`20 bps`):** `PF 0.7913`, `avgNetR -0.1529R`.
- **Cross-Symbol:** `7/19` profitable symbols; `clusterCi95 [-0.2720, +0.0912]`.
- **Qualification Verdict:** **`FAILED`** (`overallPf < 1.0`, `oosPf < 1.15`, `oosNetExpectancy <= 0`, `maxDrawdownPct > 20%`, `crossSymbolConsistent = false`).
