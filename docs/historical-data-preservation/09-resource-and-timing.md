# 09. Performance, Memory & Disk Resource Report

## Observed Programme Timings (`research/historical_data_preservation/resource_and_timing.json`)

- `archiveSeconds`: `176.522s`
- `selective1mSeconds`: `81.998s`
- `bootstrapStressSeconds`: `0.656s`
- `archiveReplaySeconds`: `30.842s`
- `totalSeconds`: `298.267s`

## Host Resource Measurements

- **At end of programme run (`preflightEnd`)**:
  - `avail_mb`: `3414.5`
  - `mem_psi_avg10`: `0.0`
  - `cpu_psi_avg60`: `50.14`
- **Post-verification host check (`free -m`, `df -h /`)**:
  - Memory: `7,941 MB` total, `3,330 MB` available
  - Disk (`/dev/sda1`): `96G` total, `78G` used, `18G` available (`82%` used; `17.86 GB` reported by archive health check)
