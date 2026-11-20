# Canonical Risk Engine Specification (Stage 2)

**Date:** 2026-11-20  
**Module:** [risk-engine.ts](file:///home/deploy/Signal-engine/packages/core/src/risk-engine.ts) (`risk-engine-v1`)  
**Existing Gate Helper:** [risk.ts](file:///home/deploy/Signal-engine/packages/core/src/risk.ts) (`assessSignalRisk`)  
**Safety Flag:** `actualUserAccountExposureKnown: false`

---

## 1. Initial Risk (`computeInitialRisk`)

Computes deterministic initial risk for both `LONG` and `SHORT`:
- `priceRisk`: `entry - stop` (LONG) or `stop - entry` (SHORT); rejects `<= 0` or non-finite values.
- `stopDistancePct`: `(priceRisk / entry) * 100`.
- `initialR`: `1`.
- `rewardRiskRatios`: per-target `reward / priceRisk`, rejecting targets on the invalid side of entry.
- `riskRelativeToAtr`: `priceRisk / atr` when ATR is supplied.
- `riskInPriceTicks`: `priceRisk / priceTickSize` when tick size is supplied.

---

## 2. Hypothetical Position Sizing (`computePositionSizing`)

Supports five explicit research sizing modes on configured `hypotheticalCapital` (never assuming actual user balance):
1. `FIXED_NOTIONAL`: fixed notional capped at `maxPositionNotionalPct`.
2. `FIXED_RISK_PCT`: `qty = (capital * riskPerTradePct / 100) / (priceRisk * contractMultiplier)`, capped at `maxPositionNotionalPct`.
3. `VOLATILITY_ADJUSTED`: scales `riskPerTradePct` by `clamp(targetVolatilityPct / atrPct, 0.25, 2.0)`.
4. `EQUAL_RISK`: equal `1R` risk budget per trade with exposure cap warning.
5. `CAPPED_EXPOSURE`: hard-capped notional exposure.

Every sizing calculation enforces `qtyStepSize` floor rounding, `minQty` validation, `contractMultiplier`, and `computeTradeCostBreakdown()` (fees, spread, slippage, funding), reporting both `theoreticalRiskAmount` and `realizedRiskAmount` (price risk + estimated round-trip cost).

---

## 3. Advisory Portfolio Risk Limits (`evaluatePortfolioRiskLimits`)

Configurable research constraints (advisory diagnostics only; never auto-suppressing production signals):
- `maxRiskPerPositionPct` (`2.0%` default)
- `maxConcurrentPositions` (`5` default)
- `maxSameSymbolExposurePct` (`30.0%` default)
- `maxDirectionalConcentrationPct` (`60.0%` default)
- `maxCorrelatedExposurePct` (`50.0%` default)
- `maxMarketWideExposurePct` (`100.0%` default)
- `maxPortfolioDrawdownPct` (`20.0%` default)

---

## 4. Auditability (`buildAuditableRiskAssessment`)

Every assessment records:
- `riskModelVersion` (`risk-engine-v1`)
- `configHash` (deterministic hash of sizing + limit config)
- `calculatedAtIso`
- `inputSnapshot`
- `initialRisk`, `positionSizing`, `portfolioLimits`
- `rejections`, `warnings`, and `actualUserAccountExposureKnown: false`.
