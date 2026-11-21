# 07 — Deployment Candidate Reproducibility

- **Branch / Commit**: `ops/final-deployment-qualification` @ `91bda56`
- **Node / pnpm**: `v22.23.2` / `10.20.0`
- **Lockfile SHA-256**: `ee2482f63b4a6c74adcbd32bb0a8ce5aa404404eefbf92c98c7c5284b9eb9e09`
- **Dockerfile**: [Dockerfile.api](file:///home/deploy/Signal-engine/Dockerfile.api) (`node:22-alpine`)
- **Candidate Tag / Digest**: `signal-engine-api:candidate-qual` (`sha256:640cba98caa2485a3832527f4313a4744687491368b04b5f7e5fb1516663a563`)
- **Previous Candidate Tag / Digest**: `signal-engine-api:candidate-ops` (`sha256:c914f158bf9f03ec05500bee1bf6b722076552ae66e5e9918e049426cc42b188`)
- **Build Duration**: `102.7s`, clean working tree (except untracked `11-comprehensive-operational-verification.md` from prior milestone), zero embedded secrets.
