# WADE-SWEEP-BMS Conditional Hypothesis Specifications

**Date:** 2026-11-20  
**Branch:** `research/wade-conditional-edge-validation`  
**Script:** [run_wade_conditional_validation.py](file:///home/deploy/Signal-engine/scripts/run_wade_conditional_validation.py)  
**Engine:** `2.0.0-portfolio-integrity` | **Cost Model:** `costs-v1`  
**Dataset:** `staging_candles_42465.json` (`42,465` candles, SHA-256 `f42b6b7339200ca1ca3dd6d165dc2c8354637ab4fd589da108f8cf706519a46c`)

---

## 1. Common Experimental Controls

All experiments share identical `WADE-SWEEP-BMS` strategy parameters (`bmsWindow=8`, `slAtrBuffer=0.2`, `swingLeftRight=2`, `minRewardRisk=2.0`, `target2Multiple=3.0`), `base` cost assumptions (`5 bps` fee/side, `2 bps` spread, `3 bps` slippage, `1 bps` funding/8h), chronological `train`/`validation`/`oos` partitions, and `4`-fold purged/embargoed (`purge_bars=5`, `embargo_bars=5`) portfolio walk-forward evaluation. Every filter evaluates only information available at or before signal bar close (`signal_time`).

---

## 2. Control & Conditional Entry Hypotheses (Stage 3)

| Experiment ID | Hypothesis ID | Config Version | Config Hash (SHA-256) | Filter / Modification Specification | Role |
|---|---|---|---|---|---|
| `EXP-WADE-V2-BASE` | `WADE-SWEEP-BMS` | `2.0.0` | `e7cc79af962e7ecd...` | Unfiltered `WADE-SWEEP-BMS` baseline (`risk_fraction=0.01`). | Baseline |
| `EXP-WADE-V2-H5` | `WADE-SWEEP-BMS-H5-SESSION` | `2.5.0-session` | `ea2ea763449b8fb6...` | Exclude setups where `signal_time` UTC hour `8 <= h < 17`. | **Control (Unchanged)** |
| `EXP-WADE-COND-A` | `WADE-COND-A-4H` | `3.1.0-4h` | `4b3f9c5f45b0185e...` | `setup.timeframe == "4h"`. | Hypothesis A |
| `EXP-WADE-COND-B` | `WADE-COND-B-SHORT` | `3.2.0-short` | `5641f3bcdb42970b...` | `setup.direction == "short"`. | Hypothesis B |
| `EXP-WADE-COND-C` | `WADE-COND-C-ASIA` | `3.3.0-asia` | `d7d8cfc57cc53815...` | `0 <= hour(signal_time_utc) < 8` (Asia session). | Hypothesis C |
| `EXP-WADE-COND-D` | `WADE-COND-D-4H-SHORT` | `3.4.0-4h-short` | `5e799880bdfa1f52...` | `setup.timeframe == "4h" and setup.direction == "short"`. | Hypothesis D |
| `EXP-WADE-COND-E` | `WADE-COND-E-4H-SHORT-ASIA` | `3.5.0-4h-short-asia` | `77a3a5e02cd4f934...` | `setup.timeframe == "4h" and setup.direction == "short" and 0 <= hour < 8`. | Hypothesis E |

---

## 3. Independent Risk-Management Experiments (Stage 5)

To separate portfolio risk controls from entry filters without optimizing position sizing to mask drawdown, six independent zero-lookahead `entry_time` caps were tested on `BASE` and `H5`:

| Experiment ID | Hypothesis ID | Config Version | Config Hash (SHA-256) | Risk-Management Rule (at `entry_time`) |
|---|---|---|---|---|
| `EXP-WADE-RM1-BASE` | `WADE-RM1-MAXCONC3-BASE` | `3.6.1-rm-conc3` | `f0aa475518d193c4...` | `BASE` + `max_concurrent_positions = 3` |
| `EXP-WADE-RM1-H5` | `WADE-RM1-MAXCONC3-H5` | `3.6.2-rm-conc3-h5` | `2be2523e5a572af2...` | `H5` + `max_concurrent_positions = 3` |
| `EXP-WADE-RM2-BASE` | `WADE-RM2-SAMEDIR2-BASE` | `3.6.3-rm-dir2` | `17f04e035ec875f2...` | `BASE` + `max_same_direction_positions = 2` |
| `EXP-WADE-RM2-H5` | `WADE-RM2-SAMEDIR2-H5` | `3.6.4-rm-dir2-h5` | `db6439b71f10c543...` | `H5` + `max_same_direction_positions = 2` |
| `EXP-WADE-RM3-H5` | `WADE-RM3-PERSYM1-H5` | `3.6.5-rm-sym1-h5` | `bd935fc4a52a54c9...` | `H5` + `max_positions_per_symbol = 1` |
| `EXP-WADE-RM4-H5` | `WADE-RM4-OPENRISK3-H5` | `3.6.6-rm-risk3-h5` | `506b7dbf0b691a2e...` | `H5` + `max_aggregate_open_risk <= 0.03` (`3%`) |
