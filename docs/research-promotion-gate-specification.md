# Research Promotion Gate Specification

**Date:** 2026-11-19  
**Service:** `ResearchPromotionGateService` ([promotion-gate.ts](file:///home/deploy/Signal-engine/packages/core/src/promotion-gate.ts))  
**API:** `POST /api/v1/research/promotion/evaluate`, `GET /api/v1/research/promotion/rankings`, `GET /api/v1/research/promotion/decisions`  
**Database:** `research_promotion_decisions` (Migration `0013_research_validation_framework.sql`)

---

## 1. Explicit Promotion State Machine

```
REGISTERED -> RESEARCHING -> VALIDATING -> INSUFFICIENT_SAMPLE | FAILED | RESEARCH_PASS
RESEARCH_PASS -> SHADOW_ELIGIBLE -> SHADOW_TESTING -> SHADOW_PASS -> APPROVAL_PENDING -> APPROVED | REJECTED
```

### Non-Negotiable Safety Invariants
1. `RESEARCH_PASS` **never** activates a strategy (`autoActivateAllowed: false` is enforced as a literal constant).
2. `SHADOW_ELIGIBLE` requires separate human/operator authorization before entering shadow workflows.
3. `APPROVAL_PENDING` requires explicit human review; all v1 (`6`), event (`3`), and v2 strategies remain `enabled=false, approved=false`.

---

## 2. Mandatory Promotion Thresholds (`DEFAULT_PROMOTION_THRESHOLDS`)

| Gate Check | Dimension | Mandatory Requirement | Blocking |
|---|---|---|---|
| `dataset_integrity` | Research Quality | `dataQualityStatus` != `INVALID` | Yes |
| `reproducibility_metadata` | Research Quality | `datasetVersion`, `implementationVersion`, `costModelVersion` present | Yes |
| `total_sample_size` | Statistical | `totalTrades >= 100` | Yes |
| `oos_sample_size` | Statistical | `oosTrades >= 30` | Yes |
| `oos_net_expectancy` | Statistical | `oosNetExpectancy > 0` | Yes |
| `oos_profit_factor` | Statistical | `oosProfitFactor >= 1.15` | Yes |
| `overall_profit_factor` | Statistical | `overallProfitFactor >= 1.00` | Yes |
| `max_drawdown` | Statistical | `maxDrawdown <= 0.20` (20%) | Yes |
| `parameter_stability` | Robustness | `isolatedParameterPeak == false` | Yes |
| `walk_forward_consistency` | Robustness | `walkForwardPositiveRatio >= 0.50` | Yes |

### Decision Rules
- **Invalid dataset or missing reproducibility metadata** $\rightarrow$ `FAILED` (blocked regardless of profit metrics).
- **Sample below minimum (`totalTrades < 100` or `oosTrades < 30`)** $\rightarrow$ `INSUFFICIENT_SAMPLE`.
- **All mandatory checks pass** $\rightarrow$ `RESEARCH_PASS`.
- **Any mandatory statistical/robustness check fails** $\rightarrow$ `FAILED`.

---

## 3. Separated Evaluation Dimensions & Transparent Ranking

The gate stores six separated dimensions (`statisticalPerformance`, `robustness`, `executionRealism`, `researchQuality`, `agentEvidence`, and `reviewerStatus`) so an excellent agent score never compensates for a losing strategy, and a profitable backtest never overrides invalid data.

For ranking within the same promotion tier (`RESEARCH_PASS` > `INSUFFICIENT_SAMPLE` > `FAILED`), a bounded `0..100` composite score is computed transparently:

$$\text{compositeScore} = \min(35, \max(0, (\text{PF}_{\text{OOS}} - 0.5) \times 25)) + \min(25, \max(0, \text{Exp}_{\text{OOS}} \times 5000)) + 20 \times \left(1 - \min\left(1, \frac{\text{MaxDD}}{0.40}\right)\right) + 20 \times \text{WF}_{\text{ratio}}$$

A high `compositeScore` **cannot** bypass any failed mandatory gate.
