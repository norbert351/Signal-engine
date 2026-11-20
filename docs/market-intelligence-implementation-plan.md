# Market Intelligence Implementation Plan (Stage 0)

**Date:** 2026-11-20  
**Branch:** `feat/market-intelligence-enhancement`

---

## Phase Sequence & Completion Gates

| Phase | Scope | Key Deliverables | Completion Gate |
|---|---|---|---|
| **Phase A** | Stage 0 Inspection & Planning | 4 Stage 0 docs (`baseline-audit`, `current-architecture`, `gap-analysis`, `implementation-plan`) | All baseline tests pass; gaps & lookahead bug (`GAP-TA-01`) documented |
| **Phase B** | Stage 1 Data Quality & Coverage | Enhanced `packages/market-data/src/validation.ts` (`HEALTHY/DELAYED/INCOMPLETE/STALE/INVALID/UNAVAILABLE`, boundary & future checks), DB coverage audit, 3 Stage 1 docs | Unit tests + staging DB coverage matrix verified |
| **Phase C** | Stage 2 Technical Analysis & Market Structure | Fix `analyzeMarketStructure()` causal init & confirmation timestamps; add liquidity sweeps, S&D zones, candlestick patterns; 4 Stage 2 docs | Non-repainting & unit tests pass |
| **Phase D** | Stage 3 & 4 Regime & Multi-Timeframe | Deterministic `MarketRegimeService` + synchronized `MultiTimeframeService`; 4 Stage 3–4 docs | Zero future leakage & timestamp sync tests pass |
| **Phase E** | Stage 5 & 6 Cross-Market & Event Intel | `CrossMarketIntelligenceService` (Pearson/Spearman, rolling stability, advisory warnings) + Event Intel audit; 4 Stage 5–6 docs | Synchronized observation & sample-size tests pass |
| **Phase F** | Stage 7 DeepSeek AI Integration | Add `deepseek` provider to `AiProviderRegistry` with bounded context, JSON schema validation, cost/token tracking, circuit breaker & fallback; 3 Stage 7 docs | Live minimal API verification (or documented error) + fallback tests pass |
| **Phase G** | Stage 8 & 9 Central Intelligence & Signal Integration | `MarketIntelligenceSnapshot` builder, migration `0014`, signal context + hard data-quality blockers (preserving deterministic authority); 2 Stage 9 docs | Existing signal & risk protections intact |
| **Phase H** | Stage 10 Historical Replay & Shadow Mode | Chronological replay script/tests, component & signal-quality comparison, non-publishing shadow evaluation; 4 Stage 10 docs | Reproducible out-of-sample evidence recorded |
| **Phase I** | Stage 11 API & Operational Visibility | Read-only endpoints in `IntelligenceController` (overview, instrument snapshot, regime, MTF, structure, cross-market, shadow) | API unit/integration tests pass |
| **Phase J** | Stage 12 & 13 Final Verification | Full `pnpm typecheck`, `pnpm test`, `pnpm build`, `pytest`, safety/DB/git checks, `docs/market-intelligence-milestone-final-report.md` | All mandatory acceptance criteria verified |
