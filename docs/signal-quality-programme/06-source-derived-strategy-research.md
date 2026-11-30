# Phase 5: Source-Derived Strategy Research (8 Frozen Hypotheses)

**Frozen Registry:** [strategy_hypotheses.json](file:///home/deploy/Signal-engine/research/signal_quality/strategy_hypotheses.json)  
**Generator:** [freeze_signal_quality_hypotheses.py](file:///home/deploy/Signal-engine/scripts/freeze_signal_quality_hypotheses.py)  
**Status:** All `8` variants pre-registered with SHA-256 hashes prior to backtesting; all remain `DISABLED`, `approved = false`, `tradingExecution = false`.

## 1. Intraday Track (`3` Variants — `1h`, `4h` HTF Context)

| Strategy ID | Source Citations | Concept & Quantifiable Rules | Frozen Hash |
| :--- | :--- | :--- | :--- |
| `SQ-INTRA-1H-BOS-RETEST-V1` | `wade-fx-setups:p005`, `p079`, `emperorbtc-stop-loss:p001` | `4h EMA20>EMA50` + `1h ADX>=22` + `1h` BOS + EMA20 pullback; `max(swing+/-0.75*ATR, 1.50%)` SL, `2.5R` TP, `48` bars | `acab8c2a8f9d512e` |
| `SQ-INTRA-1H-SWEEP-REV-V1` | `wade-fx-setups:p046`, `emperorbtc-stop-loss:p001` | `4h EMA20>EMA50` + `1h ADX>=20` + 16-bar swing sweep + rejection close; `max(sweep+/-0.75*ATR, 1.50%)` SL, `2.5R` TP, `36` bars | `b8aab764e702dc80` |
| `SQ-INTRA-1H-VOL-EXP-V1` | `emperorbtc-manual:p142`, `emperorbtc-stop-loss:p001` | `4h EMA20>EMA50` + prior compression `relATR<=0.85` -> `relATR>=1.25` + `1h` EMA alignment; `max(2.0*ATR, 1.50%)` SL, `2.5R` TP, `48` bars | `f2293ebe57856f7b` |

## 2. Swing Track (`5` Variants — `4h` & `1d`)

| Strategy ID | Source Citations | Concept & Quantifiable Rules | Frozen Hash |
| :--- | :--- | :--- | :--- |
| `SQ-SWING-4H-BOS-RETEST-V1` | `wade-fx-setups:p005`, `p079`, `emperorbtc-stop-loss:p001` | `1d EMA20>EMA50` + `4h ADX>=20` + `4h` BOS + EMA20 pullback; `max(swing+/-0.75*ATR, 2.00%)` SL, `2.8R` TP, `84` bars | `a099d336a15d3c0d` |
| `SQ-SWING-4H-DAILY-PULLBACK-V1` | `emperorbtc-manual:p142`, `candlestick-trading-bible:p010`, `emperorbtc-stop-loss:p001` | `1d EMA20>EMA50` + `1d ADX>=20` + `4h` pullback to EMA20 + rejection close; `max(2.0*ATR, 2.00%)` SL, `2.5R` TP, `84` bars | `08d640e0e5f9a97d` |
| `SQ-SWING-4H-FVG-MITIGATION-V1` | `smart-money-concepts:p018`, `p042`, `emperorbtc-stop-loss:p001` | `1d EMA20>EMA50` + `4h ADX>=18` + `4h` FVG (`>=0.35*ATR`) mitigation + confirmation close; `max(FVG+/-0.75*ATR, 2.00%)` SL, `2.8R` TP, `84` bars | `d209a428a0db93ba` |
| `SQ-SWING-1D-VOL-EXP-TREND-V1` | `wade-fx-setups:p005`, `emperorbtc-stop-loss:p001` | `1d EMA20>EMA50` + `1d ADX>=20` + `relATR>=1.05` + 20d Donchian breakout; `max(2.0*ATR, 3.00%)` SL, `3.0R` TP, `45` bars | `3441a2c0a35053f4` |
| `SQ-SWING-1D-SWEEP-CONT-V1` | `wade-fx-setups:p046`, `rayner-reversal:p006`, `emperorbtc-stop-loss:p001` | `1d EMA20>EMA50` + `1d ADX>=18` + 10d sweep + trend continuation close; `max(2.0*ATR, 3.00%)` SL, `2.8R` TP, `40` bars | `93e859eb2a4efcb9` |
