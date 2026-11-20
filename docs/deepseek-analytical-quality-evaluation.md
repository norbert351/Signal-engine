# DeepSeek Analytical Quality Evaluation (Stage 8)

**Date:** 2026-11-20  
**Module:** [deepseek-research.ts](file:///home/deploy/Signal-engine/packages/core/src/deepseek-research.ts) (`evaluateAiExplanationQuality`)

---

## 1. Evaluation Criteria & Results
- **Live Provider Baseline:** Single minimal JSON-mode call verified `HTTP 200`, `944 ms` latency, `model = deepseek-flash`, `51` tokens (`41` prompt / `10` completion).
- **Deterministic Quality Evaluator (`evaluateAiExplanationQuality`):** Checks for unsupported numeric claims (`> 100` not in allowed context numbers), presence of `risks`, presence of `invalidation_conditions`, and exact `input_snapshot_id` preservation.
- **Fallback & Circuit Breaker:** Unit tests (`deepseek-research.spec.ts` + `signal-pipeline.spec.ts`) verify `0` unsupported claims, `100%` schema compliance on fallback, and automatic circuit-breaker isolation after `3` consecutive HTTP `503` failures.
- **Limitation:** Large-scale multi-article live DeepSeek evaluation was intentionally bounded to preserve API credits; continuous live analytical accuracy tracking is deferred to authorized staging runs.
