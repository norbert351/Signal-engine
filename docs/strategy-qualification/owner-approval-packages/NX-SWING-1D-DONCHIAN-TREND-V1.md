# Candidate Evidence Package: `NX-SWING-1D-DONCHIAN-TREND-V1` (`EXP-10`)

- **Recommendation:** **`CONTINUE RESEARCH`** (`SHADOW_ONLY` prospective collection)
- **Version / Config Hash:** `1.0.0` / `6c454019d7daddf2`
- **Archive Reference:** `snap-46d5ca6a3d242516` (`1,097` `1d` bars/symbol, 19 symbols)
- **Sample Counts:** `403` raw / `108` capped (`49` train, `26` val, `33` OOS) / `97` clusters / `nEff = 107.2`
- **Historical Performance:** `20bps exp = +0.2792R` (`PF = 1.4634`), `30bps exp = +0.2688R` (`PF = 1.4418`), `oosExp20 = +0.5120R` (`oosPf20 = 1.9430`), `maxDd20 = 9.03%`
- **Cluster 95% CI (PCG32, 2,000 iters):** `[-0.018302, +0.598618]` — **FAIL** (crosses zero)
- **Multiple-Testing p-Value:** `oneSidedPValue = 0.038631`, `bonferroniPValueM12 = 0.463576` vs `0.004167` — **FAIL**
- **Walk-Forward & Concentration:** `3/4` folds positive (Fold 2 `-0.2348R`); `11/19` symbols positive; `TRXUSDT` contributes `38.44%` of total net R (`excl_TRXUSDT = +0.1954R`).
- **Prospective Shadow Progress:** `EXP-10-SWING-1D-DONCHIAN-SHADOW-V1` `RUNNING` (`1/30` observation days, `0` signals).
- **Publication Template:** [NX-SWING-1D-DONCHIAN-TREND-V1.template.json](../publication-configs/NX-SWING-1D-DONCHIAN-TREND-V1.template.json) (`DISABLED`)
