# Market Intelligence Shadow Evaluation Design (Stage 10)

**Date:** 2026-11-20  
**Modules:** [market-intelligence-snapshot.ts](file:///home/deploy/Signal-engine/packages/core/src/market-intelligence-snapshot.ts), [0014_market_intelligence_snapshots.sql](file:///home/deploy/Signal-engine/packages/database/drizzle/0014_market_intelligence_snapshots.sql), [intelligence.controller.ts](file:///home/deploy/Signal-engine/apps/api/src/intelligence.controller.ts)

---

## 1. Non-Publishing Shadow Architecture
- **Shadow Evaluation Flow:** For every candidate evaluation, `buildMarketIntelligenceSnapshot()` + `evaluateSignalWithIntelligence()` records `eligible`, `hardBlockers`, `advisoryWarnings`, `preservedLevels`, and `explanation` into `shadow_signal_evaluations`.
- **Zero-Publication Guarantee:** Because all technical and v2 strategies remain `enabled=false, approved=false`, `hardBlockers` always contains `strategy_disabled` and `strategy_unapproved` (`eligiblePublished = 0` out of `2,781` shadow evaluations in Stage 10 replay). No production Telegram messages or live signals are emitted.
- **Operational Visibility:** Read-only endpoints `/api/v1/intelligence/snapshots`, `/api/v1/intelligence/regimes`, `/api/v1/intelligence/cross-market`, and `/api/v1/intelligence/shadow-evaluations` expose shadow & intelligence records.
