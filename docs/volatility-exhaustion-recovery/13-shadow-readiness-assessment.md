# 13 — Shadow Validation Readiness Assessment

**Candidate Assessed:** `MB-VOLATILITY-01:1h_LONG` with `EXP-08-COMBINED` (`maxPerCluster=2`, `clusterRiskBudgetR=1.50R`, causal ATR% vol sizing `[0.35, 1.00]`)  
**Current State:** `RESEARCH_CANDIDATE` (NOT `STATISTICALLY_QUALIFIED`, NOT `SHADOW_READY`, NOT `APPROVED`, NOT `ENABLED`, NOT `DEPLOYED`).

---

## 1. State Separation Matrix

| State | Status | Evidence / Blocker |
| --- | --- | --- |
| Implementation Complete | Yes | `crash-cluster.ts`, `cluster-risk-engine.ts`, `crash-cluster-risk.spec.ts` |
| Research Validated | Partial | `EXP-08-COMBINED` reduces Max DD from `27.58%` to `15.93%` (`PF 1.1701`, `WF 4/7`) |
| Statistically Qualified | **No** | Cluster 95% CI `[-0.1991R, +0.3026R]` spans zero; untouched Test PF `1.0226` (`n=29`) |
| Shadow-Ready | **Conditional** | Suitable only as a **read-only research shadow observer** (`enabled=false, approved=false`) to collect new independent clusters |
| Approved / Enabled / Deployed | **No** | Prohibited; `0/6` strategies enabled/approved, `tradingExecution=false` |

---

## 2. Operational Readiness Checklist
- **Signal & Event Integrity:** Deterministic `eventKey` & `clusterId` (`crash-cluster-v1`); zero lookahead verified.
- **Risk & Sizing:** `actualUserAccountExposureKnown = false`; bounded positive sizing `[0.35%, 1.00%]` per trade; `1.50R` cluster cap.
- **Data & Safety:** `19` active symbols (`TONUSDT` disabled); `0` Twelve Data credits; `37` existing shadow evaluations untouched.
