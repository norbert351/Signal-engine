# 02. Strategy Portfolio Classification & Reversible Retirement

Audited **`29` total strategies** (`20` quantitative research strategies + `6` legacy `strategy_configs` + `3` `event_strategy_configs`) in `research/strategy_portfolio_classification/portfolio_classification.json`:

- **`PRESERVE` (`4`)**:
  - `SQ-INTRA-1H-VOL-EXP-V1` (`148` trades, `+0.2786R`, `DD 7.70%`)
  - `SQ-SWING-4H-DAILY-PULLBACK-V1` (`485` trades, `+0.1082R`, `DD 19.54%`)
  - `NX-SWING-1D-DONCHIAN-TREND-V1` (`108` trades, `+0.2792R`, `DD 8.72%` / `9.03%`)
  - `NX-SWING-1D-PULLBACK-SWING-V1` (`100` trades, `+0.1671R`, `DD 6.26%`)
- **`RETAIN FOR FURTHER RESEARCH` (`1`)**:
  - `NX-SWING-4H-EMA-TREND-V1` (`507` trades, `+0.0242R`, `DD 20.62%`)
- **`INSUFFICIENT EVIDENCE` (`5`)**:
  - `SQ-SWING-1D-VOL-EXP-TREND-V1` (`69` trades, `+0.2816R`), `SQ-SWING-1D-SWEEP-CONT-V1` (`56` trades, `+0.2669R`), and `3` disabled `event_strategy_configs`
- **`RETIRE FROM ACTIVE RESEARCH` (`19`)**:
  - `13` negative-expectancy / excessive-drawdown research strategies + `6` legacy `strategy_configs` entries (all disabled and unapproved in DB; `0` historical evidence deleted).
