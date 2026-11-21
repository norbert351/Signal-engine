# 09 — EXP-09 Readiness Specification

- **Experiment ID:** `EXP-09-HTF-A2-BFG-SHADOW-V1`
- **State:** **`READY_PENDING_OWNER_APPROVAL`** (strictly unstarted; NOT in `research_forward_experiments`)
- **Strategy Reference:** `HTF-A2-TREND-PULLBACK-SHORT:4h_SHORT:BFG_SL_MIN15_R6`
- **Frozen Config Hash:** `f97254aabcaeb0b8` (`EXP09_FROZEN_SPEC` in `packages/core/src/forward-shadow-engine.ts`)
- **Eligible Instruments:** 19 active Binance USD-M crypto perpetuals (`TONUSDT` excluded & disabled)
- **Prospective Data Integrity:** Only candles completed after `experimentStartedAtMs` (`closeTime > experimentStartedAtMs` and `closeTime <= evaluationTimestamp`) may generate prospective observations. Historical candles are used strictly for indicator/structure warmup and never imported as prospective records.
- **Observation Tracking:** All eligible signals (wins, losses, invalidated, expired, ambiguous) persisted with `signal_timestamp`, `instrument`, `direction`, `entry`, `stop`, `targets`, `regime`, `configuration_hash`, supporting intelligence, `risk_assessment`, `cost_model`, `MFE`, `MAE`, `realized_net_r`, and `outcome_status`.
- **Checkpoints (Evidence Only):** Initial operational verification -> `30` -> `50` -> `100` completed prospective observations.
