# 04 — Source-to-Signal Traceability Map

```text
[6 PDFs + 1 Infographic]
   └──> research/source-materials/knowledge-pack.json (7 sources, 614 chunks, 7 rules, 627 visual assets, 4 conflicts)
           └──> PostgreSQL (trading_knowledge_*) & TradingKnowledgeService
                   ├──> CentralIntelligenceService / AiProviderRegistry (AI Layer-2 & API commentary; read-only)
                   ├──> AgentEvaluationService (/research/agent-evaluation)
                   └──> [NEW Stage B Integration] evaluateStrategyWithIntegrity (signal-pipeline.ts)
                           └──> apps/worker/src/scanner.ts (runShadowEvaluationCycle)
                                   └──> shadow_signal_evaluations.explanation (knowledgeStatus, citations, rules, conflicts)
```

## Authority Invariant
- `TradingKnowledgeService.assessTechnicalSignal()` is strictly **read-only**.
- Deterministic quantitative levels (`entry`, `stopLoss`, `targets`) and `eligible` status cannot be overridden by RAG retrieval or AI commentary.
- Contradictory rules (`4` conflicts) remain explicitly surfaced in `knowledgeContext.conflicts` and `cautions`.
