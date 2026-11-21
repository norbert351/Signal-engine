# 02 — 333-Versus-334 Parity Investigation

- **Diagnostic Script:** `scripts/diagnose_333_vs_334.mjs`
- **Artifact:** `artifacts/htf-a2-final-verification/parity_333_vs_334_diagnosis.json`

## Root Cause
1. Both implementations used identical completed candles (`complete: true`, `closeTime <= evaluationTimestamp`).
2. `evaluateHtfHypothesesAt4hBar` (`htf-alpha-engine.ts`) with `intelligenceOptions` generated **`2,861`** raw signals.
3. `run_stage_b_optimization_validation.mjs` additionally filtered `!shockFeat.btcLedShock`, removing **`101`** `btcLedShock === true` signals (`2,760` raw signals).
4. **First Diverging Trade:** **`2026-01-19T03:59:59.999Z`**, `BCHUSDT`, `eventKey = htf_evt_a499cb09209dabafabf2`, `signalKey = htf_sig_9db240f038c1ba01434b19e6` (`btcLedShock = true`, `btcRegime4h = STRONG_DOWNTREND`, `netR = -0.4132R`).
5. Because `334` entered `BCHUSDT` at `03:59:59.999Z` (triggering `onePerSymbol` + `48h` cooldown), `333` skipped it and entered `BCHUSDT` 8 hours later (`2026-01-19T11:59:59.999Z`, `htf_sig_b1600115fd9803415da854c9`). That chronological shift cascaded across `47` trades unique to `334` and `46` trades unique to `333` (net: `334` vs `333`).

## Canonical Resolution
- Adopted **`evaluateCanonicalHtfA2Bfg` (`334` trades)** in `packages/core/src/htf-alpha-engine.ts` as the single canonical rule (uses `btcRegime4h.trendState !== "STRONG_UPTREND"` without `!btcLedShock`, since `BTC_LED` shorts were profitable at `PF = 2.8347` in `06-htf-a2-loss-attribution.md`).
- Preserved both `stage_b_optimization_results.json` (`333`) and `independent_validation_results.json` (`334`) artifacts unmodified.
