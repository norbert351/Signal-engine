# Signal Quality Optimization & Risk Failure Analysis — Final Report

**Date:** 2026-11-20  
**Branch:** `feat/signal-quality-optimization` (branched from `feat/signal-performance-validation` at `946f9c8c4f456ffe5b23aa3169c7f3a589a823ea`)  
**Frozen Dataset:** `full_crypto_19_dataset.json` (`81,719` candles, `19` crypto symbols, `SHA-256 bb96721fc06e6b51cd21da3c08ecaffd69cf6edac9b742efb1a6341b65719d45`)

---

## 1. Executive Summary & Core Discovery
1. **Baseline Reproduced:** Reproduced `market-structure-continuation` v1 (`5,825` trades, `PF 1.2751` @ `10 bps`, `OOS PF 2.3833`, `DD 99.89%` uncapped, `LONG PF 0.4327`, `SHORT PF 1.6819`).
2. **Root Cause of Drawdown & Apparent Edge:** `evaluateMarketStructureContinuation()` re-triggers on `barsSinceBreak = 0..6` (up to `7` consecutive bars per BOS event), stacking up to `275` concurrent positions (`avgConcurrency = 92.2`) across `19` correlated crypto symbols. Once BOS deduplication and `1-per-symbol` non-overlapping portfolio constraints are enforced (`dedupeBosAndOnePerSymbol`, `770` trades), **profitability collapses to `PF 0.9054`, `avgNetR -0.0589R`, `compReturn -40.67%`, `DD 76.28%`**. Every concurrency cap (`cap1..cap10`, `onePerSymbol`, `dedupeBosOnePerSymCap3`) yields `PF < 1.0` (`0.8603`–`0.9623`).
3. **Stop-Loss Clustering:** `2,653` of `3,003` (`88.3%`) stop-losses occur within `1 hour` of another stop-loss across correlated altcoins.
4. **Controlled Intelligence Ablation (`HYP-MSC-V2-DEDUPE` Falsified):** On non-overlapping `market-structure-continuation` (`770` trades), none of the intelligence filters (`B_msc_regime PF 0.8859`, `C_msc_mtf PF 0.9276`, `E_msc_vol PF 0.8954`, `F_msc_xmk PF 0.9482`, `G_msc_combined PF 0.9314`, `H_msc_combined_cap3 PF 0.7247`) lift `PF` above `1.0`.
5. **Qualification Outcome:** **Zero (`0/6`) strategies qualify.** All strategies remain disabled and unapproved.

## 2. Reports Delivered
- [signal-quality-optimization-baseline-audit.md](file:///home/deploy/Signal-engine/docs/signal-quality-optimization-baseline-audit.md)
- [signal-quality-baseline-reproduction.md](file:///home/deploy/Signal-engine/docs/signal-quality-baseline-reproduction.md)
- [market-structure-drawdown-root-cause-analysis.md](file:///home/deploy/Signal-engine/docs/market-structure-drawdown-root-cause-analysis.md)
- [market-structure-directional-performance-analysis.md](file:///home/deploy/Signal-engine/docs/market-structure-directional-performance-analysis.md)

## 3. Read-Only Research API Endpoints Added ([research.controller.ts](file:///home/deploy/Signal-engine/apps/api/src/research.controller.ts))
- `GET /api/v1/research/quality-summary`, `/strategy-comparison`, `/drawdown-analysis`, `/directional-analysis`, `/correlation-analysis`, `/intelligence-ablation`, `/cost-sensitivity`, `/walk-forward`, `/optimization-jobs`.

## 4. Verification & Safety Confirmation
- `pnpm typecheck`, `pnpm build`, `pnpm test --concurrency=2`: executed after final edits.
- **Evidence Status:** `IMPLEMENTED`, `TESTED`, `HISTORICALLY_VALIDATED` (`0/6` passed), `SHADOW_OBSERVED` (`16` active + `21` cancelled in staging). Zero strategies `QUALIFIED_FOR_REVIEW` or `APPROVED`.
- **Safety:** `tradingExecution=false`, `0` enabled/approved strategies, `TONUSDT` `enabled=false, available=false`, `twelve_data` `0` credits spent, `main` untouched, no production changes or Telegram messages sent.
