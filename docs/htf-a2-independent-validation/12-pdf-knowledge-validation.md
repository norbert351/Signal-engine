# 12 — PDF Knowledge Validation

Verified against `research/source-materials/knowledge-pack.json` and `signal_engine_staging` (`7` sources, `614` chunks, `7` rules, `627` visual assets, `4` conflicts):

| Rule ID | Source & Refs | Implementation | Reaches Eval / Changes Decision? | Historical Result | Status |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `EMPEROR-SL-INVALIDATION-01` | `emperorbtc-stop-loss` (`Sl.pdf` pp. 1, 5, 10, 15) | `minStopDistancePct >= 1.5` in `htf-alpha-engine.ts` + `TradingKnowledgeService` | **Yes** (filters `<1.5%` tight stops where baseline had `PF=0.3555`) | Improves `BFG` PF `1.3062 -> 1.3271+`, cuts DD | **Eligible (Quant Filter)** |
| `CTB-CONFLUENCE-PATTERN-01` | `candlestick-trading-bible` (`pp. 10, 45, 90, 120`) | `detectCandlestickPatterns` (`market-structure.ts`) | Tested in ablation (`E_CANDLESTICK`); **not** enabled | Degraded `HTF-A2` (`PF 1.1085 -> 1.0876`, `DD 40.81%`) | **Informational Only** |
| `WADE-SH-BMS-RTO-01` | `wade-fx-setups` (`pp. 46, 79, 111, 119`) | `analyzeLiquidity` + `analyzeMarketStructure` | Read-only RAG context; FX-only 10-pip SL conflicts with ATR | Partial (`D_LIQUIDITY` positive, `D2` over-filters) | **Research-Only** |
| `WADE-SMS-BMS-RTO-01` | `wade-fx-setups` (`pp. 15, 100`) | Read-only RAG context | No | Not tested | **Informational Only** |
| `EMPEROR-DAY-STRAT-01` | `emperorbtc-manual` (`TA 2.pdf` pp. 142–149 + infographic) | Read-only RAG context | No (`< 4H` intraday rule; not applicable to `4h` HTF) | N/A (`4h` scope) | **Research-Only (`<4H`)** |
| `RAYNER-4STAGE-REVERSAL-01` | `rayner-reversal` (`pp. 1, 6, 10, 14, 17`) | Read-only RAG context | No | Overlaps `HTF-C1` (weak) | **Informational Only** |
| `SMC-HTF-POI-LTF-CHOCH-01` | `smart-money-concepts` (`pp. 15, 28, 42, 55`) | `detectSupplyDemandZones` + RAG | Read-only RAG context; FX conflict | Not enabled | **Informational / Conflicting** |
