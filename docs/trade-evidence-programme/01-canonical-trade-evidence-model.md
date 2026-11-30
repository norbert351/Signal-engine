# 01. Canonical Trade-Level Evidence Model

**Module:** `packages/core/src/research-trade-evidence.ts`  
**Status:** Implemented & Tested  

## 1. Design Decisions

- **No New DB Migration Required:** Existing PostgreSQL tables (`research_forward_signals`, `market_candles`, `backtest_runs`) are preserved untouched. Historical strategy trade evidence is materialized deterministically into versioned JSON/JSONL artifacts (`research/trade_evidence_programme/trade_evidence.jsonl`) from `run_nextgen_backtests.py` and `run_signal_quality_research.py`.
- **Zero Fabrication Rule:** Missing fields (`mfeR`, `maeR`, `exitRegime`, or `exitPrice` when unresolved) remain `null` and are recorded in `missingDataReasons`.
- **Lifecycle Separation:** `OPEN`, `CLOSED`, `CANCELLED`, `INVALID`, `INCOMPLETE_EVIDENCE`. Only `CLOSED` trades with valid timestamps and finite `grossReturnR` / `netReturnR` enter completed-trade performance replay.
- **Immutability & Audit Trail:** `normalizeResearchTradeEvidence()` computes a deterministic 16-char `immutableHash` over core trade fields; `appendTradeEvidenceCorrection()` appends a `TradeCorrectionRecord` preserving `previousValue`, `newValue`, `reason`, and `correctedAt`.
