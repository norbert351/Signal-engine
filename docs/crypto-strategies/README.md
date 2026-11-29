# Pre-Registered Crypto Strategy Specifications (Phase 2)

**Status:** Pre-registered and hash-frozen **before** any backtest execution.  
**Machine-Readable Registry:** [crypto_strategy_specs.json](file:///home/deploy/Signal-engine/research/crypto_strategy_specs.json)  
**TypeScript Source of Truth:** [crypto-kb-specs.ts](file:///home/deploy/Signal-engine/packages/core/src/crypto-kb-specs.ts)  
**Hard Variant Cap:** `12 / 12` (no variants may be added after observing backtest results).  
**Safety Invariant:** All strategies default to `DISABLED`; `tradingExecution=false` everywhere.

---

## 1. Explicit Resolution of the 4 Recorded Knowledge Conflicts

| Conflict Key | Chosen Rule | Affected Strategies |
|---|---|---|
| `CONFLICT-SESSION-FILTER-FX-VS-CRYPTO` | 24/7 UTC-session logic (no FX London/NY killzone gating). | All 12 variants |
| `CONFLICT-STOCH-RSI-OB-OS` | Ignore Stoch RSI OB/OS (`>80/<20`) thresholds; use `%K/%D` crossover + VWAP + Pivot S/R (`TA 2.pdf` p. 146). | `KB-EMP-DAY1-15M` |
| `CONFLICT-FIXED-PIP-VS-VOLATILITY-SL` | Reject Forex fixed-pip constants (`10 pips`); use asset-native structural invalidation + `ATR(14)` buffers, and compare `STRUCTURE_ATR_BUFFER` vs `ATR_MULTIPLE` (`1.5*ATR`). | All 12 variants (`KB-SWEEP-BMS-1H-ATR` tests `1.5*ATR`) |
| `CONFLICT-OB-DEFINITION-SMC-VS-WADE` | Test both as separate pre-registered variants: direct Wade RTO vs SMC POI mitigation + LTF ChoCH confirmation. | `KB-OB-RTO-DIRECT-1H`, `KB-OB-FVG-CHOCH-1H` |

---

## 2. Frozen Specification Registry (12 Variants)

| Strategy ID | Version | Family | TF (HTF) | Stop Loss Method | Frozen `specHash` | Citations (`sourceId` / `chunkKey`) |
|---|---|---|---|---|---|---|
| `KB-MS-BOS-RETEST-1H` | `1.0.0` | Market Structure BOS + Retest | `1h` (`4h`) | `STRUCTURE_ATR_BUFFER` (`0.25*ATR`) | `068e5134cf68ba45` | `wade-fx-setups:p005`, `smart-money-concepts:p018` |
| `KB-MS-BOS-RETEST-4H` | `1.0.0` | Market Structure BOS + Retest | `4h` (`1d`) | `STRUCTURE_ATR_BUFFER` (`0.25*ATR`) | `b0231eab157afd52` | `wade-fx-setups:p005`, `smart-money-concepts:p018` |
| `KB-SWEEP-BMS-15M` | `1.0.0` | Liquidity Sweep + BMS | `15m` (`1h`) | `STRUCTURE_ATR_BUFFER` (`0.25*ATR`) | `6f623820efdebddf` | `wade-fx-setups:p046`, `emperorbtc-stop-loss:p001` |
| `KB-SWEEP-BMS-1H-ATR` | `1.0.0` | Liquidity Sweep + BMS | `1h` (`4h`) | `ATR_MULTIPLE` (`1.5*ATR`) | `0fabcf82ae4f1c57` | `wade-fx-setups:p046`, `emperorbtc-stop-loss:p001` |
| `KB-OB-RTO-DIRECT-1H` | `1.0.0` | Order Block / FVG (Wade Direct RTO) | `1h` (`4h`) | `STRUCTURE_ATR_BUFFER` (`0.25*ATR`) | `a7ffa558ce9a85fe` | `wade-fx-setups:p079` |
| `KB-OB-FVG-CHOCH-1H` | `1.0.0` | Order Block / FVG (SMC + ChoCH) | `1h` (`4h`) | `STRUCTURE_ATR_BUFFER` (`0.25*ATR`) | `dc1d174c5b21b90d` | `smart-money-concepts:p042` |
| `KB-CTB-SR-PIN-1H` | `1.0.0` | Candlestick S/R + Pin Bar | `1h` (`4h`) | `STRUCTURE_ATR_BUFFER` (`0.20*ATR`) | `393317f76d085357` | `candlestick-trading-bible:p010` |
| `KB-CTB-SR-ENGULF-15M` | `1.0.0` | Candlestick S/R + Engulfing | `15m` (`1h`) | `STRUCTURE_ATR_BUFFER` (`0.20*ATR`) | `56c7cfea00bcb21a` | `candlestick-trading-bible:p010` |
| `KB-RAYNER-STAGE-REV-1H` | `1.0.0` | Trend Reversal + Momentum | `1h` (`4h`) | `STRUCTURE_ATR_BUFFER` (`0.25*ATR`) | `b32586739c6a4f4c` | `rayner-reversal:p006`, `emperorbtc-stop-loss:p001` |
| `KB-RAYNER-STAGE-REV-4H` | `1.0.0` | Trend Reversal + Momentum | `4h` (`1d`) | `STRUCTURE_ATR_BUFFER` (`0.25*ATR`) | `115fe4c9ec577902` | `rayner-reversal:p006`, `emperorbtc-stop-loss:p001` |
| `KB-EMP-EMA-PULLBACK-1H` | `1.0.0` | EMA Trend Pullback | `1h` (`4h`) | `STRUCTURE_ATR_BUFFER` (`0.25*ATR`) | `eb2d263e2c4e586d` | `emperorbtc-stop-loss:p001`, `emperorbtc-manual:p142` |
| `KB-EMP-DAY1-15M` | `1.0.0` | EmperorBTC Day Strategy 1 | `15m` (`none`) | `STRUCTURE_ATR_BUFFER` (`0.25*ATR`) | `717f96e28fc2fc01` | `emperorbtc-manual:p142`, `emperorbtc-manual:p146`, `emperorbtc-strategy-image:01` |

---

## 3. Shared Execution, Exit, and Qualification Rules

- **No-Lookahead Guarantee:** Signals evaluate strictly on completed (`complete=true`) candles; swings use `left=2, right=2` confirmed strictly after `right` completed bars; entries are modeled at the **next candle open** (`open[i+1]`).
- **Take-Profit & Partial Exits:** `TP1 = 1.5R (50%)`, `TP2 = 2.0R (30%)`, `TP3 = 3.0R (20%)`.
- **Tier Entry Bars:**
  - `SHADOW`: Positive cost-adjusted expectancy on `train+validation`, `>= 100` total trades, `>= 30` OOS trades, frozen `specHash`.
  - `EXPERIMENTAL`: `SHADOW` bar + `OOS PF >= 1.10`, `Overall PF >= 1.0`, `Max Drawdown <= 20%`, parameter-sensitivity pass, TS/Python parity pass, and no single symbol or single market event accounting for `> 50%` of total positive profit.
  - `QUALIFIED`: Full gates (`OOS PF >= 1.15`, positive cluster-adjusted CI lower bound, multiple-testing significance, walk-forward stability, forward shadow confirmation). Agent may only **recommend**; never set.
