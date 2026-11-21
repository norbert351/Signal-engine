# 16 — Prospective Shadow Experiment Specification (Draft — NOT STARTED)

> **Status:** `READY_PENDING_OWNER_APPROVAL` — Do NOT start without explicit separate owner authorization. `EXP-08-FORWARD-SHADOW-V1` remains the sole running forward-shadow experiment.

- **Proposed Experiment ID:** `EXP-09-HTF-A2-BFG-SHADOW-V1`
- **Strategy ID:** `HTF-A2-TREND-PULLBACK-SHORT` (`version: 1.0.0`, `htf-alpha-engine.ts`)
- **Frozen Intelligence Options:** `enableStructureFilter=true`, `enableMtfFilter=true`, `enableCrossMarketFilter=true`, `minStopDistancePct=1.5`
- **Universe:** 19 active Binance USD-M crypto perpetuals (`TONUSDT` strictly excluded & disabled)
- **Timeframes:** `4h` signal bar + `1d` context + `1h` outcome resolution (completed candles only, `closeTime > experimentStartedAtMs`)
- **Entry / Stop / Target:** `entry = curr4h.close`, `stop = max(swingHigh4 + 0.4*ATR_4h, close + 1.5*ATR_4h)` with `stopDistPct >= 1.5%`, `target = 2.0R`, `maxHoldHours = 120`
- **Risk & Portfolio Controls (`R6`):** `baseRiskPerTradePct = 1.0%`, `maxConcurrentPositions = 5`, `onePerSymbol = true`, `maxPerCluster = 2`, `clusterRiskBudgetR = 1.5`, `cooldownAfterConsecutiveLosses = 1 (48h)`, `correlationExposure = { enabled: true, minCorrThreshold: 0.7 }`, `volatilitySizing = { enabled: true, baselineAtrPct: 2.0, minScale: 0.35, maxScale: 1.0 }`
- **Cost & Outcome Model:** `cost-v2-20bps`, `outcome-v3` (`simulateTradeOutcome`), `AMBIGUOUS` intrabar hits explicitly flagged
- **Schedule:** Every `4h` candle close (`00:02`, `04:02`, `08:02`, `12:02`, `16:02`, `20:02 UTC`) via isolated runner (zero historical signal imports)
- **Failure / Stop Conditions:** Any lookahead violation, `>20%` prospective drawdown, data-feed corruption, or owner pause
- **Observation Milestones (Evidence Checkpoints Only):** Operational health -> Initial observations -> `30` completed OOS trades -> `50` -> `100` -> Formal statistical review (`clusterCi95Lower > 0`, `OOS PF >= 1.15`, `DD <= 20%`).
