# 06 — Signal-Quality Research Opportunities & DeepSeek AI Audit

**Date:** 2026-11-21

---

## 1. Solving the Core Problem: Finding a Repeatable Statistical Edge

None of the 6 open-source frameworks contain profitable strategies out-of-the-box; their value is **research velocity and data breadth**:
1. **Columnar Parquet Storage (`pyarrow` / NautilusTrader pattern):** Loading `304,304` candles from JSON took several seconds per script. Storing `extended_crypto_19_dataset_v2` in Parquet reduces disk size ~10x and loads in <100ms in Python `services/research`.
2. **Vectorized NumPy/Pandas Hypothesis Pre-Screening (vectorbt pattern, implemented cleanly in-house):** Allows rapid screening of new market-structure, liquidity-sweep, or funding/basis hypotheses across 365+ days in seconds before running authoritative `outcome-v3` + `rolling-walk-forward.ts` + `dependence-analysis.ts` validation.
3. **OpenBB-Style Provider Adapters for New Orthogonal Data:** Current strategies only use OHLCV price/volume. Testing funding-rate extremes, open-interest, or macro-event catalysts requires clean provider adapters (`Fetcher[Q, R]` pattern) in `services/research` — without touching `BinanceUsdMProvider` or `TwelveDataProvider` in TS.

---

## 2. DeepSeek & AI Intelligence Audit ([deepseek-research.ts](file:///home/deploy/Signal-engine/packages/core/src/deepseek-research.ts))

- **Current Implementation:** `MARKET_RESEARCH_PROMPT_VERSION = "mkt-intel-ai-v1"`, strict schema validation (`REQUIRED_STRING_FIELDS`, `REQUIRED_ARRAY_FIELDS`), token/cost tracking, `sanitizeUntrustedArticleText()`, and deterministic fallback (`providerKey: "deterministic_fallback"`).
- **Authoritative Boundary Preserved:** AI never decides setup existence, entry/SL/TP, risk sizing, strategy eligibility, or publication eligibility.
- **High-Value AI Roles:** Post-hoc drawdown clustering commentary, regime-transition summaries, MTF conflict explanations, and formatted Telegram context summaries once a strategy qualifies.
- **Open-Source NLP Assessment:** Do **not** host local FinBERT/transformer models inside `services/research` (512MB container memory limit in `docker-compose.yml` cannot safely host PyTorch + transformer weights). Keep DeepSeek optional and asynchronous.
