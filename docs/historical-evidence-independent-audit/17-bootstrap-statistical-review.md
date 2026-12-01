# 17. Audit D: Bootstrap Statistical Review

## Independent Verification (`signoff_bootstrap_verification.json`)

- **PCG32-XSH-RR Reference Vectors (`seed=42, seq=54`)**: `6/6` exact match (`0xa15c02b7`..`0xcbed606e`).
- **TypeScript/Python Parity**: `21/21` cases exact parity (`exactParity: true`).
- **Progressive Iteration Convergence (`1k / 5k / 10k / 25k` at `46,023`-trade scale)**:
  - `1,000` vs `25,000` max bound diff: `0.000007` (`[0.099893, 0.100080]` vs `[0.099900, 0.100080]`)
  - `5,000` and `10,000` vs `25,000` max bound diff: `0.000000` (`SE = 0.000046`)
- **Correlated Series Sensitivity Check**:
  - On a synthetic AR(1) (`rho = 0.75`, `n = 240`) series, moving-block bootstrap (`block_len=8`) yields `SE` `2.052x` larger than naive i.i.d. bootstrap, confirming that ignoring within-cluster/serial dependence materially understates uncertainty.
  - **Statistical Limitation**: Increasing bootstrap iterations reduces Monte Carlo resampling variance only; it does not increase the effective independent sample size ($N_{\text{eff}}$) or resolve underlying strategy/regime sample limitations.
