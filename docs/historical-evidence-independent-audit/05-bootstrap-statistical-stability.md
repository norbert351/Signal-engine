# 05. Audit 4: Bootstrap Statistical Stability & Independent Validation

## Verified Results (`bootstrap_stability_audit.json`, `bootstrap_parity_fixtures.json`)

- **PCG32-XSH-RR Reference Vector Verification (`seed=42, seq=54`)**:
  - Exact 6/6 32-bit match against M.E. O'Neill's reference outputs: `0xa15c02b7`, `0x7b47f409`, `0xba1d3330`, `0x83d2f293`, `0xbfa4784b`, `0xcbed606e`.
- **Multiple Seeds Tested**: `[1, 42, 12345, 987654321, 4294967295]` across strong positive dependence, unequal clusters, one dominant cluster, and heavy-tailed outliers. Seed-to-seed differences matched expected Monte Carlo variation.
- **Progressive Resample Counts at 46,023-Trade Scale (`1,500` clusters, `seed=42`)**:
  - `1,000` iterations: `29.605s`, `0.046 MB` peak, `mean=0.099993`, `SE=4.7e-05`, `95% CI=[0.099893, 0.100080]`
  - `5,000` iterations: `164.533s`, `0.184 MB` peak, `mean=0.099993`, `SE=4.6e-05`, `95% CI=[0.099900, 0.100080]`
  - `10,000` iterations: `337.012s`, `0.359 MB` peak, `mean=0.099993`, `SE=4.6e-05`, `95% CI=[0.099900, 0.100080]`
  - `25,000` iterations: `824.049s`, `0.887 MB` peak, `mean=0.099993`, `SE=4.6e-05`, `95% CI=[0.099900, 0.100080]`
- **13 Cluster Structures & Independent Comparison**:
  - Compared production cluster bootstrap against an independent Python `PCG64` bootstrap and analytical Liang-Zeger cluster-robust standard errors ($N_{\text{eff}}$).
- **TypeScript/Python Parity**:
  - `21/21` parity checks passed with `0` mismatches (`exactParity: true`).
- **Statistical Interpretation**:
  - Cluster bootstrap resamples whole clusters with replacement to preserve intra-cluster dependence. Increasing iterations beyond `5,000` reduces Monte Carlo noise (`SE` stabilizes at `4.6e-05`) but does not increase effective independent sample size ($N_{\text{eff}}$).
