# 07. TypeScript / Python Parity Report

**Artifact:** `research/trade_evidence_completion/parity_results.json`

## 1. 20-Trade Deterministic Fixture Comparison

| Metric | TypeScript (`@signal-engine/core`) | Python (`run_trade_evidence_programme.py`) | Match |
|---|---:|---:|---|
| Accepted Trades | 20 | 20 | EXACT |
| Net Expectancy (R) | 0.5750 | 0.5750 | EXACT |
| Profit Factor | 2.5646 | 2.5646 | EXACT |
| Max Drawdown (%) | 1.0500 | 1.0500 | EXACT |
| Final Equity (USD) | 111,992.07 | 111,992.07 | EXACT |
| Cluster Count | 20 | 20 | EXACT |
| Effective Sample Size (`nEff`) | 20.0 | 20.0 | EXACT |
| Bootstrap 95% CI | `[0.075, 1.075]` (Mulberry32) | `[-0.05, 1.075]` (MT19937) | Expected PRNG variance on `n=20` |
