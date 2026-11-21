# 08 — DeepSeek Live Integration Verification

## 1. Environment Configuration Inspection
- Checked `.env` and `.env.staging` presence without revealing secrets: `hasDeepSeek: false`.
- Because `DEEPSEEK_API_KEY` is unset, live authenticated DeepSeek HTTP requests (`https://api.deepseek.com/chat/completions`) could not be executed. No paid credits were requested or purchased.

## 2. Verification Performed (Fallback & Contract)
- Inspected [deepseek-research.ts](file:///home/deploy/Signal-engine/packages/core/src/deepseek-research.ts):
  - Enforces `maxInputTokens: 4000`, `maxCostUsd: 0.05`, `timeoutMs: 12000` via `AbortSignal.timeout`, strict JSON schema validation (`validateMarketResearchAiOutput`), circuit breaker (60s cooldown after 3 consecutive failures), and automatic deterministic fallback (`providerKey: "deterministic_fallback"`, `usedFallback: true`).
  - `explainSignalWithDeepSeek` grounds explanations in `entry`, `stopLoss`, `targets`, `rewardRisk`, and `MarketResearchAiContext` without overriding deterministic eligibility or price levels.
- Verified via `@signal-engine/core` (`deepseek-research.spec.ts`, `signal-pipeline.spec.ts`) and `@signal-engine/api` (`dashboard.controller.spec.ts`, `platform-acceptance.spec.ts`).
- `GET /api/v1/dashboard/overview` reports `aiStatus: { deepseekConfigured: false, mode: "DETERMINISTIC_FALLBACK" }`.
