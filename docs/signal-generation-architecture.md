# Signal Generation Architecture (Stage 0)

**Date:** 2026-11-20  
**Branch:** `feat/complete-signal-generation-engine`

---

## 1. Layered Authority Architecture

1. **Data Layer (`packages/market-data`):** Binance USD-M (`crypto_perpetual`) + Twelve Data (`forex`) -> `validateCandleIntegrity()` -> `assessMarketDataQuality()` -> `market_candles`.
2. **Market Intelligence Layer (`packages/core`):**
   - `indicators.ts` + `market-structure.ts` (causal swings, BOS/CHOCH, liquidity sweeps, S/D zones, candlesticks)
   - `market-regime.ts` (`regime-v1`) + `multi-timeframe.ts` (`mtf-v1`)
   - `cross-market.ts` (`xmk-v1`) + `news-intelligence.ts` + `event-intelligence.ts`
   - `market-intelligence-snapshot.ts` (`intel-snap-v1`)
3. **Setup Detection Layer (`packages/core/src/setup-detector.ts` — to be implemented):**
   - Extracts `DETECTED -> DEVELOPING -> CONFIRMED -> INVALIDATED -> EXPIRED -> EVALUATED` setups across all 6 setup families with deterministic deduplication keys.
4. **Deterministic Signal & Risk Layer (`packages/core/src/strategies.ts`, `risk.ts`):**
   - Authoritative `direction`, `entry`, `stopLoss`, `targets`, costed `rewardRisk`, `validateRisk()`, `evaluateSignalWithIntelligence()`, and `scoreOpportunity()` (`quality-v1`).
5. **Shadow & Explanation Layer (`deepseek-research.ts`, `apps/worker`, `apps/api`):**
   - Non-publishing shadow evaluation + outcome tracking (`shadow_signal_evaluations`) + optional bounded DeepSeek explanations (never alters numerical trade levels).
