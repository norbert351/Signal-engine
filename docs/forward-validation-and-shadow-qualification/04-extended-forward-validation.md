# 04 — Milestone 6.3: Extended 50–100+ Trade Forward Validation

**Experiment ID:** `EXP-08-FORWARD-SHADOW-V1`  
**Status:** **`AWAITING_OWNER_START` (`0` resolved forward trades)**

---

## Pre-Registered Review Checkpoints (`50`, `75`, `100`, `150` Resolved Trades)
No forward trades have been collected yet (`0` observations). Once the owner starts `EXP-08-FORWARD-SHADOW-V1`, `GET /api/v1/research/forward-shadow/experiments/EXP-08-FORWARD-SHADOW-V1/performance` and `run_forward_shadow_cycle.mjs` will track each milestone (`50`, `75`, `100`, `150`) under `cost-v2-20bps`, `cost-v3-30bps`, and `cost-v2-tiered`, enforcing `maxPerCluster = 2` and `clusterRiskBudgetR = 1.50R` without modifying the frozen rules.
