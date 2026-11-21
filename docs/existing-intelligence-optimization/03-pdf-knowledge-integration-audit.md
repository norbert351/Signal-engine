# 03 — PDF Knowledge Integration Audit

## 1. Verified Database & Pack Counts (`signal_engine_staging` & `knowledge-pack.json`)
Verified directly via `psql` on `signal-engine-staging-postgres` and `research/source-materials/knowledge-pack.json`:
- `trading_knowledge_sources`: **7** (6 PDFs + 1 EmperorBTC infographic `E90030FD-7044-435D-B9C6-EF1D906E84E6.jpeg`)
- `trading_knowledge_chunks`: **614** (with deterministic 128-dim embeddings)
- `trading_knowledge_rules`: **7**
- `trading_knowledge_visual_assets`: **627**
- `trading_knowledge_conflicts`: **4** (`CONFLICT-STOCH-RSI-OB-OS`, `CONFLICT-FIXED-PIP-VS-VOLATILITY-SL`, `CONFLICT-OB-DEFINITION-SMC-VS-WADE`, `CONFLICT-SESSION-FILTER-FX-VS-CRYPTO`)

## 2. Integration Path Audit (Pre-Optimization)
`Original PDF -> Extracted Text / Visual Assets -> knowledge-pack.json + PostgreSQL -> TradingKnowledgeService`
- **Connected:** `intelligence-worker.ts`, `intelligence.controller.ts`, `research.controller.ts`, `central-intelligence.ts`, `ai-engine.ts`, `agent-evaluation.ts`.
- **Disconnected (Pre-Audit):** `scanner.ts`, `signal-pipeline.ts`, `market-intelligence-snapshot.ts`, `htf-alpha-engine.ts`, `strategies.ts`.
- **Grounding & Safety:** `NOT_FOUND_IN_SOURCE`, `RAG_UNAVAILABLE`, and `TradingKnowledgeService.verifyGroundedCitations()` are implemented and tested in `trading-knowledge.spec.ts` (6/6 passing) and `agent-evaluation.spec.ts` (1/1 passing).

## 3. Classification of All 7 Source-Derived Rules
| Rule ID | Source ID | Classification (Pre-Audit -> Post-Stage B) | Safe for Quant Eval? |
| :--- | :--- | :--- | :--- |
| `WADE-SH-BMS-RTO-01` | `wade-fx-setups` | Conflicting (`CONFLICT-SESSION-FILTER-FX-VS-CRYPTO`, FX-only 10-pip SL); research-only | Partial (requires asset-native ATR) |
| `WADE-SMS-BMS-RTO-01` | `wade-fx-setups` | Stored / Informational only (Forex-specific) | No (unspecified bar count) |
| `CTB-CONFLUENCE-PATTERN-01` | `candlestick-trading-bible` | Tested in ablation (`E_CANDLESTICK`); **degraded** HTF-A2/C1 (`PF 1.1085 -> 1.0876`) | No (hurt OOS PF) |
| `EMPEROR-DAY-STRAT-01` | `emperorbtc-manual` | Research-only (`< 4H` intraday only; not applicable to `4h` HTF) | Conditional (`15m` only) |
| `EMPEROR-SL-INVALIDATION-01` | `emperorbtc-stop-loss` | **Integrated & Actively Used** (minimum structural stop distance `>= 1.5%` on `4h` HTF-A2 + `signal-pipeline.ts` context) | **Yes** |
| `RAYNER-4STAGE-REVERSAL-01` | `rayner-reversal` | Informational / Stored (`HTF S/R` concept overlaps `HTF-C1`) | Partial |
| `SMC-HTF-POI-LTF-CHOCH-01` | `smart-money-concepts` | Conflicting (`CONFLICT-OB-DEFINITION-SMC-VS-WADE`, Forex-specific) | No |
