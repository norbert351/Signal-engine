# 04 — Browser Environment and Test Setup

- Inspected `/home/deploy/.cache/ms-playwright/chromium-1140/chrome-linux/chrome`: fails with `libatk-1.0.so.0: cannot open shared object file`.
- Confirmed via `find /usr /lib /opt /home/deploy/.cache -name "libatk-1.0.so.0"` that ATK/GUI shared libraries are absent on this headless VPS, `deploy` lacks passwordless `sudo`, and no Windows/WSL browser tunnel is connected to this session.
- **Limitation**: Real headless browser viewport rendering (`1440x900`, `1366x768`, `768x1024`, `390x844`) and live screenshots could not be executed on this VPS without root OS package installation or a remote browser tunnel.
