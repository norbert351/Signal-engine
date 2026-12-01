# Signal Engine — Research & Strategy Qualification Policy

## 1. Protected Forward-Shadow Experiments
| Experiment | State | Frozen Hash | Schedule |
| --- | --- | --- | --- |
| `EXP-08-FORWARD-SHADOW-V1` | `RUNNING` | `b62f70677f206c08` | `2 * * * *` |
| `EXP-09-HTF-A2-BFG-SHADOW-V1` | `RUNNING` | `f97254aabcaeb0b8` | `2 */4 * * *` |
| `EXP-10-SWING-1D-DONCHIAN-SHADOW-V1` | `RUNNING` | `6c454019d7daddf2` | `8 0 * * *` |

## 2. Authoritative Qualification Gates
- `FROZEN_STRATEGY_ELIGIBILITY_REGISTRY` (`packages/core/src/strategy-selection-engine.ts`) is authoritative; `RETIRED`, `INSUFFICIENT_EVIDENCE`, `RESEARCH_RETAINED`, and `SHADOW_ONLY` strategies cannot become actionable.
- `readyForResearchReevaluation` (`>=30` unique observation days and `>=30` resolved outcomes) is strictly separate from live qualification (`statisticallyQualifiedForLive = false`).
- Full statistical promotion requires passing minimum total/OOS sample size, costed expectancy, profit factor, max drawdown, walk-forward stability, cross-symbol coverage, cluster-adjusted CIs, Bonferroni multiple-testing correction, and Python/TypeScript parity.
