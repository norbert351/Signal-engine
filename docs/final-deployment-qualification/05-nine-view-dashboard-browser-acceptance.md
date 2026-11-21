# 05 — Nine-View Dashboard Browser Acceptance

**Status:** **API/CONTRACT VERIFIED; HEADLESS BROWSER VIEWPORT RENDERING NOT PERFORMED (BLOCKED BY MISSING `libatk-1.0.so.0` / NO SUDO)**

- All 9 views (`1. Overview` through `9. Settings`) and backing endpoints were verified against the live isolated candidate container `se-api-candidate-ops` (`127.0.0.1:14402`) and via JS `<script>` syntax validation (`new Function(...)`) in `platform-acceptance.spec.ts`.
- Real-browser viewport screenshots, console-log capture, and click-through DOM tests must be run from an external workstation with Chromium/Playwright over an SSH tunnel (`ssh -L 14402:127.0.0.1:14402 ...`) prior to final sign-off if visual browser QA is required.
