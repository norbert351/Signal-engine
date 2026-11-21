# 08 — Forward Research Monitoring and Read-Only APIs

**Controller:** [research.controller.ts](file:///home/deploy/Signal-engine/apps/api/src/research.controller.ts)  
**Tests:** [research.controller.spec.ts](file:///home/deploy/Signal-engine/apps/api/src/research.controller.spec.ts)

---

## 1. Read-Only Endpoints (`@Get` Only, Scoped to `research_experiment_id`)
- `GET /api/v1/research/forward-shadow/experiments`
- `GET /api/v1/research/forward-shadow/experiments/:id`
- `GET /api/v1/research/forward-shadow/experiments/:id/status`
- `GET /api/v1/research/forward-shadow/experiments/:id/signals`
- `GET /api/v1/research/forward-shadow/experiments/:id/rejections`
- `GET /api/v1/research/forward-shadow/experiments/:id/outcomes`
- `GET /api/v1/research/forward-shadow/experiments/:id/performance`
- `GET /api/v1/research/forward-shadow/experiments/:id/audit`

**Invariants:** Every endpoint returns `tradingExecution: false`, excludes `PENDING_OUTCOME` and `AMBIGUOUS` trades from performance metrics, and suppresses `profitFactor` (`null`, `sampleSufficientForPf: false`) until `resolvedTrades >= 30`. No write endpoints exist to activate or approve strategies.
