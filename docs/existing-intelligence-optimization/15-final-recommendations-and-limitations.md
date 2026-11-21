# 15 — Final Recommendations and Unresolved Limitations

## 1. Summary of Findings
- **Historical Qualification:** `HTF-A2-TREND-PULLBACK-SHORT` with existing Market Structure (`B`), MTF Alignment (`F`), Cross-Market BTC (`G`), `EMPEROR-SL-INVALIDATION-01` (`stopDistPct >= 1.5%`), and `cluster-risk-engine.ts` (`R6`: correlation exposure cap + 1-loss 48h cooldown) **passed all historical qualification gates** (`PF = 1.3850`, `OOS PF = 2.3916`, `NetR = +0.2038R`, `DD = 17.27% <= 20%`, `333` trades, `70` OOS trades, `WF = 3/6`).
- **Distinction:** `BFG_SL_MIN15__R6` is **Implemented**, **Tested**, and **Historically Validated (`QUALIFIED_FOR_REVIEW`)**, **NOT** prospectively validated and **NOT** auto-approved (`autoApproveAllowed = false`).

## 2. Unresolved Limitations
1. **Cluster-Adjusted 95% CI:** For `BFG_SL_MIN15__R6`, `clusterCi95 = [-0.0332, +0.2898]` still slightly spans zero; only `BFGD_STRUCT_MTF_XMK_LIQ__R6` (`[+0.0140, +0.3683]`) has a strictly positive cluster 95% CI, though its `DD` at `1.0%` risk is `22.27%` (`17.16%` at `0.75%` risk).
2. **Prospective Validation:** Zero prospective forward-shadow trades exist yet for `HTF-A2`; `EXP-08-FORWARD-SHADOW-V1` remains the sole active forward-shadow experiment and must not be disturbed.
3. **Database Integration Tests:** `@signal-engine/database` integration tests (`13` tests) were skipped in this offline unit run.
