# Phase 2B: Multi-Timeframe Market Structure

**Module:** [mtf-structure.ts](file:///home/deploy/Signal-engine/packages/core/src/mtf-structure.ts)  
**Tests:** [signal-quality-programme.spec.ts](file:///home/deploy/Signal-engine/packages/core/src/signal-quality-programme.spec.ts)

## Zero-Lookahead Causal Definitions
- **Causal Pivots:** A swing high/low at `pivotIndex` is strictly confirmed only at `confirmedAtIndex = pivotIndex + rightBars` (`leftBars=3, rightBars=3`), verified by truncation parity tests.
- **Structure Events:** `BOS_BULL`, `BOS_BEAR`, `CHOCH_BULL`, `CHOCH_BEAR`, `LIQUIDITY_SWEEP_BULL`, `LIQUIDITY_SWEEP_BEAR`.
- **Objective Fair Value Gaps (`fvgs`):** 3-bar imbalance `>= 0.25 * ATR(14)` tracked for subsequent mitigation.
- **Cross-Timeframe Alignment (`evaluateMtfAlignment`):** Compares `15m` vs `1h`/`4h`, `1h` vs `4h`/`1d`, `4h` vs `1d`, and `1d` vs `1d`, explicitly logging `disagreements` without blindly rejecting countertrend setups.
