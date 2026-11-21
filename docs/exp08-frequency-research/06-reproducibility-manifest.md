# 06 — Reproducibility Manifest

- **Branch:** `research/exp08-frequency-analysis` (branched from `research/forward-validation-and-shadow-qualification` @ `57c911b`)
- **Frozen Experiment ID:** `EXP-08-FORWARD-SHADOW-V1`
- **Frozen Configuration Hash:** `b62f70677f206c08` ([exp08-baseline-manifest.json](file:///home/deploy/Signal-engine/artifacts/volatility-forward-shadow/exp08-baseline-manifest.json))
- **Frozen Detector Implementation:** `evaluateFrozenExp08OnLatestBar`, `clusterForwardSignals`, `resolveForwardOutcomeV3` in [forward-shadow-engine.js](file:///home/deploy/Signal-engine/packages/core/dist/forward-shadow-engine.js)
- **Dataset:** `extended_crypto_19_dataset_v2.json` (SHA-256: `b1aaea032388c82baafb9759247f5e42e878f4be77cbdcbd0b6f1127931459c6`)
- **Research Script:** [run_exp08_frequency_research.mjs](file:///home/deploy/Signal-engine/scripts/run_exp08_frequency_research.mjs)
- **Generated Artifact:** [frequency_analysis.json](file:///home/deploy/Signal-engine/artifacts/exp08-frequency-research/frequency_analysis.json)
- **Command:** `node scripts/run_exp08_frequency_research.mjs`
- **Isolation Confirmed:** `EXP-08-FORWARD-SHADOW-V1` staging DB state (`RUNNING`), `started_at`, cron (`2 * * * *`), `.env.staging`, and `strategy_configs` were untouched.
