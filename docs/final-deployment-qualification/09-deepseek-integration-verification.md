# 09 — DeepSeek Integration Verification

## 1. Configuration & Live Authenticated Verification
- `DEEPSEEK_API_KEY` was securely persisted in `.env` (`0600` permissions, `.gitignore` protected, never printed or committed).
- Executed **one** controlled authenticated call via `explainSignalWithDeepSeek` (`packages/core/dist/index.js`) on a grounded `BTCUSDT 4h SHORT` (`HTF-A2-TREND-PULLBACK-SHORT`) setup (`entry=90000`, `stopLoss=92000`, `targets=[86000]`):
  - `providerKey`: `"deepseek"`
  - `usedFallback`: `false`
  - `validationPassed`: `true` (`validationErrors: []`)
  - `model`: `"deepseek-flash"`
  - `inputTokens`: `450`, `outputTokens`: `758`
  - `estimatedCostUsd`: `$0.000955`
  - `durationMs`: `4293`
  - `preservedLevels`: `{ entry: 90000, stopLoss: 92000, targets: [86000] }` (unmodified by AI)
- Verified `aiStatus` in `signal-engine-api:candidate-qual` reports `{ deepseekConfigured: true, mode: "DEEPSEEK_LIVE" }` when `DEEPSEEK_API_KEY` is supplied.
- Failure/fallback matrix (missing key, HTTP 401/429/500, timeout, invalid JSON, empty content, circuit breaker) remains verified by `deepseek-research.spec.ts` and `signal-pipeline.spec.ts`.
