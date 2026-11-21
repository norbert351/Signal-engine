# 03 — Milestone 6.2: Initial 30-Trade Forward Review

**Experiment ID:** `EXP-08-FORWARD-SHADOW-V1`  
**Status:** **`AWAITING_OWNER_START` (`0` forward observations collected)**

---

## Current Checkpoint State
Per Part 3.6 and Part 17, `EXP-08-FORWARD-SHADOW-V1` has **not** been started without explicit owner authorization, and **0** historical trades have been imported as forward observations.

| Metric | Threshold / Expectation | Current Forward Value | Status |
| --- | --- | ---: | --- |
| Resolved Forward Trades | `30` (First Review Checkpoint) | `0` | `PENDING_START` |
| Accepted / Rejected Signals | All recorded | `0 / 0` | `PENDING_START` |
| Effective Sample Size (`N_eff`) | Tracked via `analyzeTradeDependence` | `0` | `PENDING_START` |
| Independent Clusters | Tracked via `crash-cluster-v1` | `0` | `PENDING_START` |
| Net PF / Avg Net R / Max DD | Suppressed until `>= 30` resolved | `n/a` | `INSUFFICIENT_EVIDENCE` |
| Sequential Confidence Sequence | `computeSequentialConfidenceSequence` | `PRE_30_OPERATIONAL` | `PENDING_START` |
