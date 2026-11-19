# Source RAG Grounding Validation

## 1. Grounding & Citation Invariants Verified

1. **Page-Level Citation Format:** Every retrieved passage carries `sourceId`, `filename`, `pdfPageIndex1`, `printedPage`, `epistemicStatus`, `visualAssetRefs`, and `citationTag` (`[sourceId p.X]`).
2. **`NOT_FOUND_IN_SOURCE` Enforcement:** Queries containing no domain overlap (`lexicalScore === 0` or `score < minScore`) return `status: "NOT_FOUND_IN_SOURCE"` with `citations: []` and zero fabricated citations.
3. **Anti-Hallucination Citation Verifier:** `TradingKnowledgeService.verifyGroundedCitations()` parses `[sourceId p.X]` tags from generated text and rejects any tag absent from `retrievedCitations` (verified in unit test by rejecting `[emperorbtc-manual p.999]`).
4. **Conflict & Cross-Asset Guardrails:**
   - Queries on Stoch RSI + VWAP + Pivot Points surface `CONFLICT-STOCH-RSI-OB-OS` (`emperorbtc-manual` p. 146 ignores OB/OS vs retail OB/OS).
   - Queries on stop-loss placement surface `CONFLICT-FIXED-PIP-VS-VOLATILITY-SL` (`wade-fx-setups` 10-pip FX guideline vs `emperorbtc-stop-loss` structural invalidation).
   - Crypto signals (`BTCUSDT`) referencing Forex-only rules receive explicit cross-asset caution notes.
5. **Staging Database Verification:** `trading_knowledge_sources` (7), `trading_knowledge_chunks` (614), `trading_knowledge_rules` (7), `trading_knowledge_visual_assets` (627), and `trading_knowledge_conflicts` (4) populated and verified in `signal-engine-staging-postgres`.
