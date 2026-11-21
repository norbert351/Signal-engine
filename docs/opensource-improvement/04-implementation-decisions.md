# 04 — Implementation Decisions & Product Relevance Filter

**Date:** 2026-11-21

Every approved change passes the 7-question Product Relevance Filter without duplicating existing code or introducing license-encumbered dependencies:

| Proposed Change | Passes Relevance Filter? | Decision | Justification |
|---|---|---|---|
| `catalog.py` (Parquet/PyArrow catalog) | Yes (Q4: Research speed/accuracy) | **APPROVE** | Eliminates slow full-JSON parsing; Apache-2.0 `pyarrow`; preserves JSON `v1`/`v2` |
| `screener.py` (NumPy/Pandas pre-screener) | Yes (Q4: Research speed) | **APPROVE** | Uses existing `numpy`/`pandas`; avoids `vectorbt` Commons Clause; `outcome-v3` remains authoritative |
| `validation.py` `compute_dependence_stats()` | Yes (Q2, Q4: Validation parity) | **APPROVE** | Mirrors TS `dependence-analysis.ts` in-place |
| `portfolio-accounting.ts` consecutive-loss cooldown | Yes (Q3: Risk protection) | **APPROVE** | Clean-room Freqtrade `StoplossGuard` pattern in existing module |
| Telegram bot commands / formatting rewrite | No | **REJECT** | `apps/worker/src/{telegram,format}.ts` already complete |
| OpenBB / TA-Lib / NautilusTrader / LEAN integration | No | **REJECT** | Redundant, license-incompatible, or excessive runtime complexity |
| New DB tables / API routes | No | **NOT_REQUIRED** | Existing schema (`0001..0019`) and APIs already cover all needs |
