# Event-to-Market Impact Validation (Stage 6)

**Date:** 2026-11-20  
**Modules:** [ai-engine.ts](file:///home/deploy/Signal-engine/packages/core/src/ai-engine.ts), [intelligence.spec.ts](file:///home/deploy/Signal-engine/packages/core/src/intelligence.spec.ts)

---

## 1. Reproducible Event Impact Methodology
- `MarketImpactService.measurePostEventImpact()` in `packages/core/src/ai-engine.ts` evaluates strictly closed candles after `eventTimeMs` (`1`-bar and `4`-bar price reaction %, `volatilityRatio`, `volumeRatio`, and `trending_expansion | volatile_chop | normal` classification).
- Missing or insufficient post-event candles return `null` reaction fields rather than fabricating values.
- Existing unit tests (`intelligence.spec.ts`, `13/13` passing) verify syndication deduplication, prompt-injection sanitization, zero-future-leakage event impact windows, and `CentralIntelligenceService` 7D evidence fusion.
