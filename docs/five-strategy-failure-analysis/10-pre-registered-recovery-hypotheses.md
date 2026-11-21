# 10 — Pre-Registered Recovery Hypotheses (`11` Total, `<= 3` per Strategy)

Pre-registered in [run_controlled_recovery_experiments.mjs](file:///home/deploy/Signal-engine/scripts/run_controlled_recovery_experiments.mjs) prior to execution (MHT = `11` hypotheses; `UNTOUCHED_OOS` preserved; `cost-v2-20bps` primary + `10/30/50/tiered`):

1. `REC-A1-MIN-STOP-ATR` (`ALPHA-TREND-PULLBACK-V1`): Enforce min stop `>= 1.2 * ATR` to cut `0.144R` cost drag.
2. `REC-A2-DEEP-PULLBACK-ATR` (`ALPHA-TREND-PULLBACK-V1`): Require `low <= EMA20` (`LONG`) / `high >= EMA20` (`SHORT`) + min stop `>= 1.2 * ATR`.
3. `REC-A3-SHORT-TREND-ONLY` (`ALPHA-TREND-PULLBACK-V1`): `SHORT`-only aligned with `4h` bearish bias + min stop `>= 1.2 * ATR`.
4. `REC-B1-STRONG-WICK-STOP` (`ALPHA-LIQUIDITY-SWEEP-V1`): Require rejection wick `>= 0.45 * range` + min stop `>= 1.2 * ATR`.
5. `REC-B2-EQHL-POOLS-ONLY` (`ALPHA-LIQUIDITY-SWEEP-V1`): Restrict to `EQH`/`EQL`/`PDH`/`PDL` pools + min stop `>= 1.2 * ATR`.
6. `REC-C1-TIGHT-RANGE-STOP` (`ALPHA-BREAKOUT-RETEST-V1`): Tighter consolidation (`boxWidth <= 4.5 * ATR`) + min stop `>= 1.2 * ATR`.
7. `REC-C2-STRONG-RETEST-VOL` (`ALPHA-BREAKOUT-RETEST-V1`): Breakout volume `>= 1.5×` average + min stop `>= 1.2 * ATR`.
8. `REC-D1-MIN-STOP-3TOUCH` (`ALPHA-SR-REJECTION-V1`): Min stop `>= 1.2 * ATR` to reduce `0.2202R` cost drag.
9. `REC-D2-TREND-ALIGNED-SR` (`ALPHA-SR-REJECTION-V1`): Require `4h` trend bias aligned with rejection + min stop `>= 1.2 * ATR`.
10. `REC-E1-STRICT-SQUEEZE-VOL` (`ALPHA-VOL-COMPRESSION-V1`): Exclude `HIGH`/`EXTREME` volatility + min stop `>= 1.2 * ATR`.
11. `REC-E2-LONG-NORMAL-VOL` (`ALPHA-VOL-COMPRESSION-V1`): `LONG`-only in `NORMAL`/`LOW` volatility + min stop `>= 1.2 * ATR`.
