# Readiness 13: `NX-SWING-1D-DONCHIAN-TREND-V1` — SHADOW Eligibility & Prospective Specification

**Date (UTC):** 2026-11-30  
**Candidate:** `NX-SWING-1D-DONCHIAN-TREND-V1` v1.0.0 (`configHash: 6c454019d7daddf2`)  
**Qualification Status:** **`INCONCLUSIVE`** (NOT `QUALIFIED` — failed `bonferroniSignificant`, `p = 0.06002 > 0.004167`).  
**SHADOW Eligibility Verdict:** **CONDITIONAL / 1 BLOCKING PREREQUISITE (`TypeScript/Python Parity`)**.  
All `7` empirical, statistical, cost, and data-integrity SHADOW requirements **PASS**; **1** engineering parity requirement **FAILS** because the strategy is not yet implemented in TypeScript (`packages/core`).

---

## 1. SHADOW Eligibility Gate-by-Gate Matrix

| # | SHADOW Requirement | Verdict | Observed Evidence |
| :--- | :--- | :--- | :--- |
| 1 | Positive cost-adjusted train & validation expectancy | **PASS** | Train `net20_exp = +0.1308R` (`PF 1.2017`); Val `net20_exp = +0.2632R` (`PF 1.4452`); combined `+0.1767R`. |
| 2 | At least `100` total trades | **PASS** | `108` portfolio-capped trades (`403` raw uncapped). |
| 3 | At least `30` OOS trades | **PASS** | `33` portfolio-capped OOS trades (`net20_exp = +0.5238R`, `oosPf = 1.9648`). |
| 4 | Frozen specification & verified hash | **PASS** | Frozen in [strategy_specs.json](file:///home/deploy/Signal-engine/research/crypto_next_generation/strategy_specs.json), `configHash = 6c454019d7daddf2`. |
| 5 | Deterministic TypeScript / Python parity | **FAIL** | Implemented in Python ([run_nextgen_backtests.py](file:///home/deploy/Signal-engine/scripts/run_nextgen_backtests.py)) only; `0` matches in `packages/` or `apps/`. Must add TS evaluator + parity suite before SHADOW start. |
| 6 | Reproducible backtest evidence | **PASS** | Deterministic script + [track_b_swing_results.json](file:///home/deploy/Signal-engine/research/crypto_next_generation/track_b_swing_results.json) + `10/10` Python unit tests. |
| 7 | Valid cost & funding assumptions | **PASS** | `cost-v2-20bps` (`PF 1.4694`), `cost-v3-30bps` (`PF 1.4477`), + `1.0 bps/8h` funding carry. |
| 8 | No lookahead or incomplete-candle leakage | **PASS** | Next-bar-open entry, `is_complete = true` filter, `0` ambiguous ties on `1d`. |
| — | *Stricter QUALIFIED Gate (Bonferroni `N=12`)* | *FAIL* | `p = 0.06002 > 0.004167` -> remains `INCONCLUSIVE`, NOT `QUALIFIED`. |

---

## 2. Prospective SHADOW Experiment Specification (Frozen Proposal — NOT STARTED)

Registration in `research_forward_experiments` is **blocked until**: (a) TypeScript/Python parity is implemented & verified (`100%` match), and (b) explicit owner approval is granted.

```json
{
  "experimentId": "EXP-10-SWING-1D-DONCHIAN-SHADOW-V1",
  "experimentVersion": "1.0.0",
  "strategyReference": "NX-SWING-1D-DONCHIAN-TREND-V1:1.0.0:1d_DONCHIAN20",
  "configurationHash": "6c454019d7daddf2",
  "state": "PROPOSED_FROZEN_NOT_STARTED",
  "tradingExecution": false,
  "market": "crypto_perpetual",
  "symbols": [
    "BTCUSDT", "ETHUSDT", "BNBUSDT", "SOLUSDT", "XRPUSDT",
    "DOGEUSDT", "ADAUSDT", "LINKUSDT", "AVAXUSDT", "LTCUSDT",
    "DOTUSDT", "TRXUSDT", "SUIUSDT", "NEARUSDT", "APTUSDT",
    "ARBUSDT", "OPUSDT", "UNIUSDT", "BCHUSDT"
  ],
  "excludedSymbols": ["TONUSDT"],
  "timeframe": "1d",
  "contextTimeframe": "1d",
  "entryRules": {
    "trendBias": "1d EMA20 > EMA50 (LONG) or EMA20 < EMA50 (SHORT)",
    "regimeGate": "1d ADX(14) >= 18",
    "trigger": "1d closed candle breaks prior 20-bar Donchian high (LONG) or low (SHORT)",
    "executionReferencePrice": "Next 1d bar open after signal close"
  },
  "exitRules": {
    "stopLoss": "2.00 * ATR(14), floored at 3.00% distance from entry",
    "takeProfit": "3.00R fixed target",
    "maxHoldBars": 45,
    "maxHoldHours": 1080
  },
  "portfolioRiskCaps": {
    "onePerSymbol": true,
    "maxConcurrentPositions": 5,
    "maxPerCluster": 2,
    "baseRiskPerTradePct": 1.0
  },
  "candleCompletionPolicy": "Require is_complete = true; evaluate strictly after 00:00 UTC daily close.",
  "signalExpiryAndDeduplication": {
    "signalExpiryHours": 24,
    "dedupKey": "(experiment_id, symbol, timeframe, signal_bar_open_time, direction)"
  },
  "costAndFundingModel": {
    "primary": "cost-v2-20bps",
    "stress": "cost-v3-30bps",
    "fundingBpsPer8h": 1.0,
    "outcomeVersion": "outcome-v3"
  },
  "observationAndMinimumEvidence": {
    "minimumObservationDays": 90,
    "minimumClosedShadowTrades": 25,
    "minimumIndependentClusters": 20,
    "targetObservationDays": 180
  },
  "pauseAndTerminationConditions": {
    "autoPauseIfDrawdownPctExceeds": 15.0,
    "autoPauseIfConsecutiveLosses": 6,
    "terminateIfAfter25TradesExpectancyBelowR": -0.10,
    "terminateIfDataIntegrityFailure": true
  },
  "immutableAuditRecords": [
    "research_forward_experiments (configuration_hash, config, state)",
    "research_forward_signals (immutable signal_hash, entry, sl, tp, expiry)",
    "shadow_signal_transitions (lifecycle state transitions)",
    "shadow_reports (periodic reconciliation)"
  ]
}
```

---

## 3. Recommendation

1. **Do NOT register or start `EXP-10` yet.**
2. **Next Authorized Engineering Step (if approved):** Implement `NX-SWING-1D-DONCHIAN-TREND-V1` in `packages/core` TypeScript and add a deterministic TS/Python parity test suite matching [run_nextgen_backtests.py](file:///home/deploy/Signal-engine/scripts/run_nextgen_backtests.py) (`100%` signal & exit parity).
3. Once parity passes, request owner signoff to register `EXP-10-SWING-1D-DONCHIAN-SHADOW-V1` in staging (`SHADOW` only, `tradingExecution = false`, `EXP-08` & `EXP-09` untouched).
