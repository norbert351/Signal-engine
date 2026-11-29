# Pre-Registered Strategy Specifications (Frozen Before Backtesting)

**Frozen Artifact:** [strategy_specs.json](file:///home/deploy/Signal-engine/research/crypto_next_generation/strategy_specs.json)  
**Generator:** [freeze_nextgen_specs.py](file:///home/deploy/Signal-engine/scripts/freeze_nextgen_specs.py)  
**Total Variants:** `12` (`6` Track A Intraday + `6` Track B Swing) — hard cap `12` respected.  
**Execution & Activation Posture:** `status = PRE_REGISTERED`, `enabled = false`, `approved = false`, `tradingExecution = false`, `backtestExecuted = false`.

---

## 1. Track A — Intraday (`15m`, `1h`) Frozen Registry

| Strategy ID | TF / HTF | Family | Stop-Loss Model (with Floor) | Target / Max Hold | Citations | Frozen Hash |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `NX-INTRA-1H-MS-REGIME-V1` | `1h` / `4h` | `market_structure_bos_retest` | Swing `+/- 0.60*ATR`, floor `1.25%` | `2.20R` / `48` bars | `wade-fx-setups:p005`, `p079`, `emperorbtc-stop-loss:p001` | `0dec86bdd8f86d90` |
| `NX-INTRA-1H-OB-CHOCH-V1` | `1h` / `4h` | `smc_order_block_choch` | OB distal `+/- 0.60*ATR`, floor `1.25%` | `2.50R` / `48` bars | `smart-money-concepts:p018`, `p042`, `emperorbtc-stop-loss:p001` | `3ad673d7ccd587e7` |
| `NX-INTRA-1H-EMA-PULLBACK-V1` | `1h` / `4h` | `ema_trend_pullback` | `max(swing+0.5*ATR, 1.5*ATR)`, floor `1.25%` | `2.20R` / `48` bars | `emperorbtc-manual:p142`, `candlestick-trading-bible:p010`, `emperorbtc-stop-loss:p001` | `8b663030ed9fc875` |
| `NX-INTRA-1H-VWAP-SR-CROSS-V1` | `1h` / `4h` | `vwap_pivot_stochrsi` | `1.50*ATR(14)`, floor `1.25%` | `2.00R` / `36` bars | `emperorbtc-manual:p146`, `emperorbtc-strategy-image:01`, `emperorbtc-stop-loss:p001` | `24edbb61f59439ed` |
| `NX-INTRA-15M-SWEEP-BMS-V1` | `15m` / `1h` | `liquidity_sweep_bms` | Sweep `+/- 0.60*ATR`, floor `0.80%` | `2.50R` / `96` bars | `wade-fx-setups:p046`, `p079`, `emperorbtc-stop-loss:p001` | `046a0fac798b0ed1` |
| `NX-INTRA-15M-VOL-BREAKOUT-V1` | `15m` / `1h` | `volatility_expansion_breakout` | `1.75*ATR(14)`, floor `0.85%` | `2.50R` / `96` bars | `wade-fx-setups:p005`, `emperorbtc-manual:p142`, `emperorbtc-stop-loss:p001` | `d59dc233b39b9f46` |

---

## 2. Track B — Swing (`4h`, `1d`) Frozen Registry

| Strategy ID | TF / HTF | Family | Stop-Loss Model (with Floor) | Target / Max Hold | Citations | Frozen Hash |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `NX-SWING-4H-MS-BOS-V1` | `4h` / `1d` | `market_structure_bos_retest` | Swing `+/- 0.75*ATR`, floor `2.00%` | `2.50R` / `84` bars | `wade-fx-setups:p005`, `p079`, `emperorbtc-stop-loss:p001` | `0a75ef8f0840eeb1` |
| `NX-SWING-4H-EMA-TREND-V1` | `4h` / `1d` | `ema_trend_pullback` | `2.00*ATR(14)`, floor `2.00%` | `2.50R` / `84` bars | `emperorbtc-manual:p142`, `candlestick-trading-bible:p010`, `emperorbtc-stop-loss:p001` | `fd650b25aa52fccf` |
| `NX-SWING-4H-OB-MITIGATION-V1` | `4h` / `1d` | `smc_order_block_choch` | OB distal `+/- 0.75*ATR`, floor `2.00%` | `2.80R` / `84` bars | `smart-money-concepts:p018`, `p042`, `emperorbtc-stop-loss:p001` | `4fa0a2d38c933565` |
| `NX-SWING-4H-STAGE-REV-V1` | `4h` / `1d` | `stage_base_breakout` | `2.00*ATR(14)`, floor `2.00%` | `2.50R` / `84` bars | `rayner-reversal:p006`, `emperorbtc-stop-loss:p001` | `34419c2d5d52649a` |
| `NX-SWING-1D-DONCHIAN-TREND-V1` | `1d` / `1d` | `donchian_macro_trend` | `2.00*ATR(14)`, floor `3.00%` | `3.00R` / `45` bars | `wade-fx-setups:p005`, `emperorbtc-stop-loss:p001` | `6c454019d7daddf2` |
| `NX-SWING-1D-PULLBACK-SWING-V1` | `1d` / `1d` | `daily_ema_pullback_swing` | `1.80*ATR(14)`, floor `3.00%` | `2.50R` / `35` bars | `emperorbtc-manual:p142`, `candlestick-trading-bible:p010`, `emperorbtc-stop-loss:p001` | `c41a6ddad4a03483` |
