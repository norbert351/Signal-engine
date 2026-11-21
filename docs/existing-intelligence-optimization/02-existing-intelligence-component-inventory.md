# 02 — Existing Intelligence Component Inventory

| Component | Implementation | Pre-Audit Consumers | Operational Usage | Downstream Decision Impact (Pre-Audit) |
| :--- | :--- | :--- | :--- | :--- |
| **Market Structure** | `analyzeMarketStructure` (`indicators.ts`) | `strategies.ts`, `setup-detector.ts`, `market-regime.ts`, `regime-engine-v2.ts`, `multi-timeframe.ts`, `market-intelligence-snapshot.ts` | Computed in `scanner.ts` snapshots | **Unused** in `evaluateSignalWithIntelligence` and `htf-alpha-engine.ts` |
| **Liquidity Intelligence** | `analyzeLiquidity` (`market-structure.ts`) | `multi-timeframe.ts`, `market-intelligence-snapshot.ts`, `htf-alpha-engine.ts` (Family D), `multi-strategy-alpha.ts` | Computed in `scanner.ts` snapshots | **Unused** in `evaluateSignalWithIntelligence` and HTF-A2/C1 |
| **Candlestick Patterns** | `detectCandlestickPatterns` (`market-structure.ts`) | `market-intelligence-snapshot.ts` | Computed in `scanner.ts` snapshots | **Unused** in `evaluateSignalWithIntelligence` (ablation shows it hurts HTF-A2/C1) |
| **Market Regime Engine v2** | `detectMarketRegimeV2` (`regime-engine-v2.ts`) | `htf-alpha-engine.ts`, `multi-strategy-alpha.ts`, `forward-shadow-engine.ts` | Used in `EXP-08` & HTF research | **Missing** from `MarketIntelligenceSnapshot` (which used `regime-v1`) |
| **Multi-Timeframe (MTF)** | `analyzeMultiTimeframe` (`multi-timeframe.ts`) | `market-intelligence-snapshot.ts` | Advisory warnings in `evaluateSignalWithIntelligence` | Advisory only; not used in `htf-alpha-engine.ts` |
| **Cross-Market Intelligence** | `analyzePairRelationship` (`cross-market.ts`) | `correlated-events.ts` | Not passed by `scanner.ts` or `signal-pipeline.ts` | **Disconnected** from `buildMarketIntelligenceSnapshot` |
| **Volatility & Shock** | `atr`, `computeCausalShockFeatures` (`crash-cluster.ts`) | `regime-engine-v2.ts`, `cluster-risk-engine.ts` | Used in research & `EXP-08` | Active in portfolio sizing & cluster assignment |
| **News & Event Intelligence** | `news-intelligence.ts`, `event-intelligence.ts`, `central-intelligence.ts` | `intelligence-worker.ts`, `intelligence.controller.ts` | Event context & AI fusion | Informational / advisory; never overrides deterministic engine |
| **PDF Knowledge RAG** | `TradingKnowledgeService` (`trading-knowledge.ts`) | `central-intelligence.ts`, `ai-engine.ts`, `agent-evaluation.ts`, `intelligence-worker.ts`, `intelligence.controller.ts`, `research.controller.ts` | AI Layer-2 & API retrieval | **Zero connection** to `scanner.ts` or `signal-pipeline.ts` |
