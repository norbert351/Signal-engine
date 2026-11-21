# 09 — Entry, Exit, and Risk Counterfactual Analysis (`IN_SAMPLE + VALIDATION`)

Controlled single-dimension counterfactuals on the development split (`IN_SAMPLE + VALIDATION`; `UNTOUCHED_OOS` held out):

| Strategy | Baseline (`20bps`) PF | `0 bps` PF | `1.5R` Target PF | `2.5R` Target PF | `SHORT`-Only PF | `LONG`-Only PF | `Normal/Low Vol` PF |
| :--- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| `ALPHA-TREND-PULLBACK-V1` | 0.8197 | **1.0335** | 0.7857 | 0.8281 | 0.9301 | 0.6833 | 0.8393 |
| `ALPHA-LIQUIDITY-SWEEP-V1` | 0.6238 | 0.7947 | 0.6020 | 0.6785 | 0.7609 | 0.5192 | 0.6371 |
| `ALPHA-BREAKOUT-RETEST-V1` | 0.7360 | 0.9825 | 0.7595 | 0.7798 | 0.7689 | 0.7006 | 0.6972 |
| `ALPHA-SR-REJECTION-V1` | 0.7294 | **1.0172** | 0.6884 | 0.7451 | 0.8374 | 0.6107 | 0.7650 |
| `ALPHA-VOL-COMPRESSION-V1` | 0.6512 | 0.8546 | 0.6460 | 0.6431 | 0.5606 | 0.8011 | 0.6843 |

- **Takeaway:** Neither changing target R-multiples (`1.5R`/`2.5R`), filtering volatility, nor restricting direction alone lifts any strategy above `PF = 1.0` at `20 bps` in development.
