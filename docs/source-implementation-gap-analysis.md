# Source Implementation Gap Analysis

**Audited Codebase:**
- `packages/core/src/indicators.ts` (341 lines)
- `packages/core/src/strategies.ts` (538 lines — 6 v1 technical strategies)
- `packages/core/src/risk.ts` (5 lines)
- `packages/core/src/ai-engine.ts` (597 lines) & `packages/core/src/central-intelligence.ts` (395 lines)
- `services/research/signal_engine_research/strategies.py` (926 lines — Python mirror of the 6 v1 strategies)
- Staging Database `strategy_configs` (6 v1 strategies, all `enabled=false, approved=false`) & `event_strategy_configs` (3 event strategies, all `enabled=false, approved=false`). *Note: 0 v2 strategies exist in `origin/main` or `signal_engine_staging`.*

---

## 1. Critical Findings & Divergences

1. **VWAP Implementation Divergence (`packages/core/src/indicators.ts#L180-L200`):**
   - **Current Code:** `vwap(candles, period?)` computes either a cumulative VWAP from bar `0` of the input array or a rolling `period`-bar VWAP.
   - **Source Requirement (`TA 2.pdf` p. 145):** EmperorBTC Strategy 1 uses TradingView **session-anchored VWAP** (resets at UTC `00:00` daily session boundary) on timeframes `< 4H`. Using a non-anchored cumulative VWAP over arbitrary candle lookback windows causes drift relative to actual daily session VWAP.
2. **Missing Technical Primitives from Sources:**
   - **Daily Fibonacci Pivot Points (`TA 2.pdf` p. 143):** `P`, `R1–R5`, `S1–S5` computed from prior UTC day's High/Low/Close using TradingView's Fibonacci formula (`R1 = P + 0.382*(H-L)`, `R2 = P + 0.618*(H-L)`, `R3 = P + 1.000*(H-L)`, etc.).
   - **Stochastic RSI (`TA 2.pdf` p. 146):** `%K` and `%D` lines over RSI series, with crossover detection (ignoring OB/OS thresholds per source).
   - **Candlestick Pattern Geometry (`Candlestick Trading Bible`):** No deterministic Hammer, Shooting Star, Pin Bar (`wick >= 2x body`), Bullish/Bearish Engulfing, Doji, Morning/Evening Star, or Inside Bar detectors exist in `indicators.ts`.
   - **Liquidity Sweep & Order Block / FVG (`Wade FX` & `SMC`):** `analyzeMarketStructure()` in `indicators.ts` implements `HH/HL/LH/LL`, `BOS_UP/DOWN`, and `CHOCH_UP/DOWN` with proper anti-lookahead confirmation (`swing.index + right < i`), **but** lacks:
     - Liquidity sweep (`Stop Hunt` / `Turtle Soup`) detection (wick beyond prior swing high/low followed by close back inside).
     - `Order Block` (last opposite-colored candle prior to BMS) and `FVG` (3-candle imbalance).
     - `Fibonacci OTE` (`50%` equilibrium, `61.8%–78.6%` retracement zone).
   - **4-Stage Cycle / Accumulation Base (`Rayner Reversal`):** `trendFromEma()` only classifies `up | down | range`. No Stage 1 Accumulation / Stage 3 Distribution basing detector exists for `trend-reversal-momentum`.
3. **Positive Existing Safety & Causality Findings:**
   - `analyzeMarketStructure()` (`indicators.ts#L287-L288`) properly waits `right` bars (`swing.index + right < i`) before confirming a swing high/low, preventing lookahead bias in `BOS`/`CHOCH`.
   - `onlyClosedCandles()` (`index.ts#L63-L67`) enforces closed-candle-only evaluation and strictly increasing `closeTime`.
   - `risk.ts` & `validateSignalLevels()` (`index.ts#L69-L99`) enforce deterministic R:R (`>= 2`), stop side validation, and `maximumStopDistancePct`.
   - `CentralIntelligenceService.correlateTechnicalSignal()` (`central-intelligence.ts#L197-L315`) strictly preserves quantitative `entry`, `stopLoss`, `targets`, and never overrides a failed quantitative check.

---

## 2. Prioritized Improvement Proposals (Research-Only First)

| Priority | Improvement | Grounded Source | Target Module | Safety Scope |
|---|---|---|---|---|
| **P1** | Add `sessionVwap`, `dailyFibonacciPivots`, `stochasticRsi` | `emperorbtc-manual` (pp. 142–149) + Strategy Image | `packages/core/src/indicators.ts` & research ablation | Deterministic math; read-only research |
| **P2** | Add `detectCandlestickPatterns` (Pin Bar, Engulfing, Hammer, Shooting Star, Inside Bar) | `candlestick-trading-bible` | `packages/core/src/indicators.ts` | Require S/R / trend confluence; never standalone |
| **P3** | Add `detectLiquiditySweeps` & `detectFairValueGaps` / `OrderBlocks` + `fibonacciOte` | `wade-fx-setups`, `smart-money-concepts` | `packages/core/src/indicators.ts` | Anti-lookahead confirmed swings only |
| **P4** | Integrate Trading Knowledge RAG into `CentralIntelligenceService` & `AiEngine` | All 6 PDFs + Image | `packages/core/src/central-intelligence.ts`, `ai-engine.ts` | Non-authoritative; graceful fallback if unavailable |
| **P5** | Run isolated baseline + source-rule ablations in Python research engine | `EmperorBTC Strategy 1`, `CTB Pin/Engulfing at S/R`, `Wade Sweep+BMS` | `services/research/` / isolated script | All strategies remain `enabled=false, approved=false` |
