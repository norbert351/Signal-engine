# 10. Remediation Report

**Branch:** `feat/crypto-signal-pipeline`  
**Audit Starting Commit:** `f337e6e`  

## 1. Remediations Implemented

1. **Causal Integrity Boundary (`2948c3b`) — `packages/core/src/nextgen-market-intelligence.ts`:**
   - **Defect:** `assessMarketDataIntegrity` was called on raw `input.candles` (before `closedOnly` filtering `<= input.nowMs`), causing future candles in a historical array to inflate `incompleteBars` and shift `dataIntegrityScore`.
   - **Fix:** Filter `closedOnly` (`complete !== false && closeMs <= input.nowMs`) first and pass `closedOnly` to `assessMarketDataIntegrity`.
   - **Regression Test:** `nextgen-intelligence.spec.ts` asserts strict `toEqual` full-object equality between a 140-bar series with 10x/25x/100x future spikes after `nowAt110` vs the 110-bar prefix.

2. **Strategy Degradation & Sample Sufficiency (`37ab21e`) — `packages/core/src/nextgen-continuous-validation.ts` & `scripts/run_nextgen_continuous_validation.py`:**
   - **Defect:** `v1` used `minRequiredSamples = 20` (TS) / `oosTrades < 15` (Python), did not distinguish `NEVER_QUALIFIED` (`qualified = false`) from proven-edge degradation, and mixed full-sample DD/PF with OOS expectancy (falsely marking `NX-SWING-4H-OB-MITIGATION-V1` `CRITICAL` despite `+0.1417R` OOS expectancy and `1.2377` OOS PF).
   - **Fix:** Aligned TS and Python on `minRequiredSamples = 30`, added `previouslyQualified`, `edgeHistoryState` (`INSUFFICIENT_EVIDENCE` | `NO_PROVEN_EDGE` | `PROVEN_EDGE_INTACT` | `PROVEN_EDGE_DEGRADED`), and baseline decay checks; Python now evaluates OOS PF (`oosPf20bps`) and OOS expectancy vs `trainValExp20bps`.
   - **Before -> After (14 Strategies):** `CRITICAL: 7 -> 4`, `DEGRADED: 2 -> 3`, `WATCH: 1 -> 2`, `INSUFFICIENT: 0 -> 4`, `HEALTHY: 4 -> 1`.

3. **Timestamp-Aligned Portfolio Correlation (`37ab21e`) — `packages/core/src/nextgen-signal-portfolio-intel.ts`:**
   - **Defect:** `computeRollingReturnCorrelation` aligned series by positional array index only.
   - **Fix:** Added `computeTimestampedRollingCorrelation` intersecting strictly on matching timestamps before computing trailing correlation.

4. **Atomic Report Output & Source Staleness Metadata (`37ab21e`) — `scripts/run_nextgen_continuous_validation.py`:**
   - **Defect:** Direct `write_text` risked partial JSON on crash and omitted upstream evaluation timestamps.
   - **Fix:** Added `atomic_write_json` (`tempfile.mkstemp` + `fsync` + `os.replace`) and `sourceTimestamps` in `continuous_validation_report.json` (`v2`).

5. **Dashboard Clarity (`f866568`) — `apps/api/src/dashboard.ui.ts`:**
   - **Defect:** `renderNextgenIntelligence()` omitted `INSUFFICIENT` counts and `Edge History` (`NO_PROVEN_EDGE`) context beside `CRITICAL` badges.
   - **Fix:** Added `INSUFFICIENT` summary count, `Edge History` column, and explicit banner explaining that `CRITICAL`/`DEGRADED` on `DISABLED` strategies reflects historical OOS/backtest metrics (`NO_PROVEN_EDGE`), not live losses.
