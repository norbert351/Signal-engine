# 03. External Open-Source Strategy Catalogue & License Review

## Inspected Candidates

| Candidate Strategy | Repository & Source File | License | Origin / Integration Decision |
|---|---|---|---|
| **Bollinger + Keltner Squeeze Breakout** (`OSS-SWING-4H-BB-KC-SQUEEZE-V1`) | `https://github.com/jicheolha/crypto-trading-bot` (`Bollinger + Keltner Squeeze`) | `MIT` | **Integrated** (`FAITHFUL_EXTERNAL_REIMPLEMENTATION`) |
| **ATR Supertrend Trend Flip** (`OSS-SWING-4H-SUPERTREND-ATR-V1`) | `https://github.com/hackingthemarkets/supertrend-crypto-bot` (`supertrend.py`) | `MIT-Educational` | **Integrated** (`FAITHFUL_EXTERNAL_REIMPLEMENTATION`) |
| **Causal Ichimoku Kumo Breakout** (`OSS-SWING-1D-ICHIMOKU-CLOUD-V1`) | `https://github.com/fearless-spider/IKH-Quant-Connect` (`main.py`) | `MIT` | **Integrated** (`FAITHFUL_EXTERNAL_REIMPLEMENTATION`, Chikou look-ahead omitted) |
| `freqtrade/freqtrade-strategies` (`Supertrend.py`) | `https://github.com/freqtrade/freqtrade-strategies/blob/main/user_data/strategies/Supertrend.py` | `GPL-3.0` | **Rejected** (copyleft license incompatibility) |
| `jilv220/BB_RPB_TSL` | `https://github.com/jilv220/BB_RPB_TSL` | `GPL-3.0` / Hyperopt | **Rejected** (hyperopt overfitting risk + GPL-3.0) |
