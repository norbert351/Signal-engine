# Signal Engine — Complete Strategy Portfolio & Evidence Audit

**Audit Date (UTC):** `2026-12-02`
**Branch:** `research/strategy-qualification-and-telegram-launch` (base HEAD `f9ba0241dfe10687ca72b0e055388b76a9dd05c6`)
**Frozen Archive Snapshot:** `snap-46d5ca6a3d242516` (`19` USDT-margined symbols across `15m`, `1h`, `4h`, `1d`; `TONUSDT` disabled/excluded)

---

## 1. Executive Summary

- **Authoritative Frozen Registry (`FROZEN_STRATEGY_ELIGIBILITY_REGISTRY` in `packages/core/src/strategy-selection-engine.ts`):** **34 strategies** audited.
  - **22 `RETIRED`** (6 original technical, 9 NextGen, 4 Signal Quality, 3 New Original/External Catalogue).
  - **7 `INSUFFICIENT_EVIDENCE`** (3 event strategies, 2 Signal Quality 1d strategies, 2 New Original/External Catalogue 1d strategies).
  - **4 `RESEARCH_RETAINED`** (`SQ-SWING-4H-DAILY-PULLBACK-V1`, `SQ-INTRA-1H-VOL-EXP-V1`, `NX-SWING-1D-PULLBACK-SWING-V1`, `NX-SWING-4H-EMA-TREND-V1`).
  - **1 `SHADOW_ONLY`** (`NX-SWING-1D-DONCHIAN-TREND-V1`, running as `EXP-10-SWING-1D-DONCHIAN-SHADOW-V1`).
  - **0 `QUALIFIED_FOR_OWNER_REVIEW`** and **0 `APPROVED_FOR_TELEGRAM`**.
- **Active Forward Shadow Experiments (`research_forward_experiments` in `signal_engine_staging`):**
  - `EXP-08-FORWARD-SHADOW-V1` (`MB-VOLATILITY-01:1h_LONG:EXP-08-COMBINED`, `b62f70677f206c08`): `RUNNING` (`3/30` unique observation days).
  - `EXP-09-HTF-A2-BFG-SHADOW-V1` (`HTF-A2-TREND-PULLBACK-SHORT:4h_SHORT:BFG_SL_MIN15_R6`, `f97254aabcaeb0b8`): `RUNNING` (`8/30` unique observation days).
  - `EXP-10-SWING-1D-DONCHIAN-SHADOW-V1` (`NX-SWING-1D-DONCHIAN-TREND-V1:1.0.0:1d_DONCHIAN20`, `6c454019d7daddf2`): `RUNNING` (`1/30` unique observation days).
- **Live DB Strategy Tables (`signal_engine_staging`):**
  - `strategy_configs`: 6 rows (original 6 technical strategies), all `enabled = false`.
  - `strategy_evaluation_registry`: 6 rows, all `enabled = false`, `approved = false`.
  - `event_strategy_configs`: 3 rows (`Pre-Event Positioning`, `Post-Event Momentum Continuation`, `Post-Event Exhaustion Reversal`), all `enabled = false`; `event_backtest_runs`: `0` rows.

---

## 2. Complete Strategy Inventory & Evidence Table

### 2.1 Promising / Retained / Shadow Candidates (5 Registry Strategies)

| Strategy ID | Config Hash | TF | Raw / Capped / OOS | OOS Exp (20bps) | OOS PF (20bps) | Overall PF (20bps) | Max DD (20bps) | Cluster 95% CI | p-Value / Threshold | Registry Status | Portfolio Classification |
|---|---|---|---|---:|---:|---:|---:|---|---|---|---|
| `SQ-SWING-4H-DAILY-PULLBACK-V1` | `08d640e0e5f9a97d` | `4h` | 1,802 / 485 / 123 | `+0.1131R` | `1.1750` | `1.1681` | `18.44%` | `[+0.0321, +0.3420]` | `0.027153` vs `0.00625` | `RESEARCH_RETAINED` | `PRESERVE` |
| `NX-SWING-1D-DONCHIAN-TREND-V1` (`EXP-10`) | `6c454019d7daddf2` | `1d` | 403 / 108 / 33 | `+0.5120R` | `1.9430` | `1.4634` | `9.03%` | `[-0.0183, +0.5986]` | `0.463576` (Bonf m=12) vs `0.004167` | `SHADOW_ONLY` | `PRESERVE` (Shadow) |
| `SQ-INTRA-1H-VOL-EXP-V1` | `f2293ebe57856f7b` | `1h` | 221 / 148 / 47 | `+0.0329R` | `1.0500` | `1.4728` | `7.48%` | `[-0.0265, +0.4744]` | `0.133832` vs `0.00625` | `RESEARCH_RETAINED` | `PRESERVE` |
| `NX-SWING-1D-PULLBACK-SWING-V1` | `c41a6ddad4a03483` | `1d` | 311 / 99 / 28 | `+0.0451R` | `1.0742` | `1.3405` | `8.27%` | `[-0.0922, +0.4536]` | `0.231199` | `RESEARCH_RETAINED` | `PRESERVE` |
| `NX-SWING-4H-EMA-TREND-V1` | `fd650b25aa52fccf` | `4h` | 1,844 / 507 / 123 | `-0.0562R` | `0.9203` | `1.0323` | `20.41%` | `[-0.0753, +0.1989]` | `0.404424` | `RESEARCH_RETAINED` | `RESEARCH_CONTINUATION` |

### 2.2 Insufficient Evidence (7 Registry Strategies)

| Strategy ID | Group | TF | Capped / OOS | OOS Exp (20bps) | OOS PF (20bps) | Cluster 95% CI | Blocking Gap | Registry Status |
|---|---|---|---:|---:|---:|---|---|---|
| `SQ-SWING-1D-VOL-EXP-TREND-V1` | Signal Quality | `1d` | 69 / 20 | `+0.4470R` | `1.7720` | `[-0.2255, +0.6202]` | `totalTrades < 100`, `oosTrades < 30`, CI crosses 0 | `INSUFFICIENT_EVIDENCE` |
| `SQ-SWING-1D-SWEEP-CONT-V1` | Signal Quality | `1d` | 56 / 15 | `+0.1326R` | `1.3336` | `[-0.1031, +0.5926]` | `totalTrades < 100`, `oosTrades < 30`, CI crosses 0 | `INSUFFICIENT_EVIDENCE` |
| `ORIG-SWING-1D-TSMOM-VOL-TARGET-V1` | Original Catalogue | `1d` | — / 29 | `-0.1361R` | — | `[-0.2765, +0.2534]` | `oosTrades < 30`, negative OOS exp, `p=1.0` | `INSUFFICIENT_EVIDENCE` |
| `OSS-SWING-1D-ICHIMOKU-CLOUD-V1` | External OSS (MIT) | `1d` | — / 24 | `+0.5098R` | — | `[-0.1435, +0.5243]` | `oosTrades < 30`, CI crosses 0, `pBonf=0.71219` | `INSUFFICIENT_EVIDENCE` |
| `pre-event-positioning` | Event | Event | 0 / 0 | — | — | — | `0` `event_backtest_runs` | `INSUFFICIENT_EVIDENCE` |
| `post-event-momentum` | Event | Event | 0 / 0 | — | — | — | `0` `event_backtest_runs` | `INSUFFICIENT_EVIDENCE` |
| `post-event-reversal` | Event | Event | 0 / 0 | — | — | — | `0` `event_backtest_runs` | `INSUFFICIENT_EVIDENCE` |

### 2.3 Retired Strategies (22 Registry Strategies)

- **6 Original Technical (`strategy_configs`, all `enabled=false`):** `ema-trend-pullback` (`6a4f9edd72f86c93`), `market-structure-continuation` (`052ff38a541e7238`), `range-breakout-retest` (`b4fb8eb768b7c54d`), `support-resistance-rejection` (`0eeef572de05c454`), `trend-reversal-momentum` (`29d55297d9b575ed`), `volatility-expansion-breakout` (`8639afb52cc59e10`).
- **9 NextGen (`RETIRED`):**
  - Intraday (`track_a_intraday_results.json`): `NX-INTRA-15M-SWEEP-BMS-V1` (`oosPf20=0.7401`), `NX-INTRA-15M-VOL-BREAKOUT-V1` (`oosPf20=0.8956`), `NX-INTRA-1H-EMA-PULLBACK-V1` (`oosPf20=0.7867`), `NX-INTRA-1H-MS-REGIME-V1` (`oosPf20=0.7401`), `NX-INTRA-1H-OB-CHOCH-V1` (`oosPf20=0.7838`), `NX-INTRA-1H-VWAP-SR-CROSS-V1` (`oosPf20=0.8392`).
  - Swing (`track_b_swing_results.json`): `NX-SWING-4H-MS-BOS-V1` (`oosPf20=0.7661`), `NX-SWING-4H-OB-MITIGATION-V1` (`overallPf20=0.9980`, `ci95=[-0.1615, 0.1808]`), `NX-SWING-4H-STAGE-REV-V1` (`oosPf20=0.8256`).
- **4 Signal Quality (`RETIRED`):** `SQ-INTRA-1H-BOS-RETEST-V1` (`oosPf20=0.6848`), `SQ-INTRA-1H-SWEEP-REV-V1` (`oosPf20=0.7904`, `dd=96.56%`), `SQ-SWING-4H-BOS-RETEST-V1` (`oosPf20=0.7460`), `SQ-SWING-4H-FVG-MITIGATION-V1` (`oosPf20=0.9305`, `dd=32.22%`).
- **3 New Original / External Catalogue (`RETIRED`):** `ORIG-INTRA-4H-COMPRESSION-BREAK-V1` (`oosExp20=-0.5027R`), `OSS-SWING-4H-BB-KC-SQUEEZE-V1` (`oosExp20=0.0000R`), `OSS-SWING-4H-SUPERTREND-ATR-V1` (`oosExp20=-0.1203R`).

---

## 3. Research Reconciliation & Discrepancy Findings

1. **`EXP-10` (`NX-SWING-1D-DONCHIAN-TREND-V1`) Metric Reconciliation (`research/exp10_priority_review/exp10_statistical_reconciliation.json`):**
   - `track_b_swing_results.json` evaluated `1,095` `1d` bars/symbol (`oosPf20=1.9648`, pre-PCG32 CI `[+0.0041, +0.6449]`, unadjusted `p=0.06002`).
   - Canonical frozen archive `snap-46d5ca6a3d242516` contains `1,097` `1d` bars/symbol (+2 trailing OOS days). With canonical PCG32-XSH-RR bootstrap (`seed=42`, 2,000 iterations) and `m=12` Bonferroni correction (`0.038631 * 12 = 0.463576`), `clusterBootstrap95CI = [-0.0183, +0.5986]` crosses zero and `bonferroniPValueM12 = 0.463576 > 0.004167`.
2. **Event Strategy Evidence Gap:** `event_strategy_configs` has 3 rows (`enabled=false`), while `event_backtest_runs` has `0` rows in `signal_engine_staging`, confirming `INSUFFICIENT_EVIDENCE`.
3. **Universe Integrity:** `TONUSDT` remains `enabled=false, available=false` across `instruments` and excluded from `snap-46d5ca6a3d242516`.
4. **Look-Ahead & Ambiguity Audit:** `ambiguousTrades = 0` across NextGen/SQ backtest runs; conservative intra-bar stop-first tie-breaking and `next-bar open` entry (`bars[idx + 1].open`) enforced.
