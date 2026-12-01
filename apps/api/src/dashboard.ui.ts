export const dashboardHtml = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>Signal Engine — Quantitative Intelligence Terminal</title>
  <style>
    :root {
      --bg: #0b0e14;
      --panel: #111622;
      --panel-2: #161c2c;
      --border: #232b3e;
      --text: #e2e8f0;
      --muted: #8b9bb4;
      --accent: #38bdf8;
      --green: #22c55e;
      --red: #ef4444;
      --amber: #f59e0b;
      --mono: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
      --sans: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
    }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      background: var(--bg);
      color: var(--text);
      font-family: var(--sans);
      font-size: 13px;
      line-height: 1.45;
    }
    .layout { display: grid; grid-template-columns: 230px 1fr; min-height: 100vh; }
    @media (max-width: 900px) { .layout { grid-template-columns: 1fr; } aside { border-right: none; border-bottom: 1px solid var(--border); flex-direction: row; flex-wrap: wrap; align-items: center; padding: 10px 12px; gap: 4px; } .brand { width: 100%; border-bottom: none; padding: 2px 4px 6px; margin-bottom: 2px; } .nav-btn { padding: 6px 8px; font-size: 12px; } }
    aside {
      background: var(--panel);
      border-right: 1px solid var(--border);
      padding: 16px 12px;
      display: flex;
      flex-direction: column;
      gap: 6px;
    }
    .brand { font-weight: 700; font-size: 15px; letter-spacing: 0.4px; padding: 4px 8px 12px; border-bottom: 1px solid var(--border); margin-bottom: 6px; }
    .brand small { display: block; color: var(--muted); font-weight: 500; font-size: 11px; margin-top: 2px; }
    .nav-btn {
      background: transparent;
      border: 1px solid transparent;
      color: var(--muted);
      text-align: left;
      padding: 8px 10px;
      border-radius: 6px;
      cursor: pointer;
      font-size: 13px;
      font-weight: 500;
    }
    .nav-btn:hover { background: var(--panel-2); color: var(--text); }
    .nav-btn.active { background: var(--panel-2); border-color: var(--border); color: var(--accent); }
    main { padding: 18px 22px; min-width: 0; overflow-x: hidden; }
    @media (max-width: 640px) { main { padding: 12px; } }
    .topbar {
      display: flex;
      flex-wrap: wrap;
      justify-content: space-between;
      align-items: center;
      gap: 10px;
      padding-bottom: 14px;
      margin-bottom: 16px;
      border-bottom: 1px solid var(--border);
    }
    .badges { display: flex; flex-wrap: wrap; gap: 6px; }
    .badge {
      font-family: var(--mono);
      font-size: 11px;
      padding: 3px 8px;
      border-radius: 4px;
      border: 1px solid var(--border);
      background: var(--panel);
      color: var(--muted);
    }
    .badge.ok { color: var(--green); border-color: #1e3a29; }
    .badge.warn { color: var(--amber); border-color: #3f2e12; }
    .badge.danger { color: var(--red); border-color: #451a1a; }
    .badge.info { color: var(--accent); border-color: #163a4f; }
    .grid { display: grid; gap: 12px; grid-template-columns: repeat(auto-fit, minmax(min(100%, 210px), 1fr)); margin-bottom: 16px; }
    .card {
      background: var(--panel);
      border: 1px solid var(--border);
      border-radius: 8px;
      padding: 14px;
      min-width: 0;
    }
    .card h3 { margin: 0 0 8px; font-size: 12px; text-transform: uppercase; letter-spacing: 0.5px; color: var(--muted); }
    .metric { font-family: var(--mono); font-size: 22px; font-weight: 700; }
    .sub { color: var(--muted); font-size: 11px; margin-top: 4px; }
    .banner {
      background: #17140d;
      border: 1px solid #4a3915;
      color: #fbbf24;
      padding: 10px 14px;
      border-radius: 6px;
      margin-bottom: 14px;
      font-size: 12px;
    }
    .filters {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
      margin-bottom: 14px;
      align-items: center;
    }
    input, select, button.action {
      background: var(--panel);
      border: 1px solid var(--border);
      color: var(--text);
      padding: 7px 10px;
      border-radius: 6px;
      font-size: 12px;
    }
    button.action { background: var(--panel-2); cursor: pointer; color: var(--accent); font-weight: 600; }
    button.action:hover { border-color: var(--accent); }
    table { width: 100%; border-collapse: collapse; font-size: 12px; }
    th, td { padding: 8px 10px; text-align: left; border-bottom: 1px solid var(--border); }
    th { color: var(--muted); font-weight: 600; font-size: 11px; text-transform: uppercase; }
    tr.clickable { cursor: pointer; }
    tr.clickable:hover { background: var(--panel-2); }
    code, pre { font-family: var(--mono); font-size: 11px; }
    pre {
      background: #080b10;
      border: 1px solid var(--border);
      padding: 10px;
      border-radius: 6px;
      overflow-x: auto;
      max-height: 360px;
      margin: 8px 0 0;
    }
    .split { display: grid; gap: 14px; grid-template-columns: repeat(auto-fit, minmax(min(100%, 340px), 1fr)); margin-bottom: 14px; }
    .table-wrap { overflow-x: auto; width: 100%; }
    .empty { color: var(--muted); padding: 18px; text-align: center; }
    .kv { display: grid; grid-template-columns: 160px 1fr; gap: 6px 10px; font-size: 12px; }
    @media (max-width: 640px) { .kv { grid-template-columns: 1fr; gap: 2px 10px; } .filters input, .filters select { max-width: 100%; } }
    .kv .k { color: var(--muted); }
    .kv .v { font-family: var(--mono); word-break: break-word; }
    svg.chart { width: 100%; height: 150px; background: #080b10; border: 1px solid var(--border); border-radius: 6px; }
  </style>
</head>
<body>
  <div class="layout">
    <aside>
      <div class="brand">
        SIGNAL ENGINE
        <small>Quantitative Intelligence Terminal</small>
      </div>
      <button class="nav-btn active" data-view="overview">1. Overview</button>
      <button class="nav-btn" data-view="signals">2. Signals</button>
      <button class="nav-btn" data-view="strategies">3. Strategies</button>
      <button class="nav-btn" data-view="intelligence">4. Market Intelligence</button>
      <button class="nav-btn" data-view="analytics">5. Analytics</button>
      <button class="nav-btn" data-view="research">6. Research Lab</button>
      <button class="nav-btn" data-view="experiments">7. Experiments</button>
      <button class="nav-btn" data-view="notifications">8. Notifications</button>
      <button class="nav-btn" data-view="settings">9. Settings</button>
      <button class="nav-btn" data-view="scanner">10. Market Scanner</button>
      <button class="nav-btn" data-view="track-record">11. Track Record</button>
      <button class="nav-btn" data-view="nextgen-intel">12. Next-Gen Intelligence</button>
      <button class="nav-btn" data-view="trade-evidence">13. Trade Evidence</button>
      <button class="nav-btn" data-view="experiment-monitoring">14. Experiment Monitoring</button>
    </aside>
    <main>
      <div class="topbar">
        <div>
          <strong id="view-title">Overview</strong>
          <span class="sub" id="view-sub" style="margin-left:8px;">Read-only signal &amp; research telemetry</span>
        </div>
        <div class="badges">
          <span class="badge danger">tradingExecution=false</span>
          <span class="badge warn">autoApproveAllowed=false</span>
          <span class="badge">TONUSDT=DISABLED</span>
          <span class="badge info" id="ai-mode-badge">AI: checking...</span>
          <span class="badge ok" id="api-health-badge">API: checking...</span>
        </div>
      </div>
      <div id="content"><div class="empty">Loading live telemetry...</div></div>
    </main>
  </div>

  <script>
    const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
    const fmtDate = (v) => v ? new Date(v).toISOString().replace("T", " ").slice(0, 19) + "Z" : "—";
    const api = async (path) => {
      const tok = typeof sessionStorage !== "undefined" ? sessionStorage.getItem("signal_dashboard_token") : null;
      const headers = tok ? { "x-dashboard-token": tok } : {};
      const r = await fetch("/api/v1" + path, { headers });
      if (r.status === 401) {
        const err = new Error("HTTP 401: Dashboard access token required");
        err.status = 401;
        throw err;
      }
      if (!r.ok) throw new Error("HTTP " + r.status);
      return r.json();
    };

    let currentView = "overview";
    let intelSymbol = "BTCUSDT";
    const el = (id) => document.getElementById(id);

    function svgLineChart(points, label) {
      if (!points || points.length < 2) {
        return '<div class="empty">Not enough resolved points yet for ' + esc(label) + ' curve.</div>';
      }
      const w = 520, h = 140, pad = 16;
      const ys = points.map((p) => Number(p.y ?? 0));
      const minY = Math.min(0, ...ys), maxY = Math.max(0.5, ...ys);
      const spanY = maxY - minY || 1;
      const coords = ys.map((y, i) => {
        const x = pad + (i / Math.max(1, ys.length - 1)) * (w - pad * 2);
        const py = h - pad - ((y - minY) / spanY) * (h - pad * 2);
        return x.toFixed(1) + "," + py.toFixed(1);
      }).join(" ");
      const zeroY = (h - pad - ((0 - minY) / spanY) * (h - pad * 2)).toFixed(1);
      const last = ys[ys.length - 1];
      const stroke = last >= 0 ? "#22c55e" : "#ef4444";
      return \`<svg class="chart" viewBox="0 0 \${w} \${h}" preserveAspectRatio="none">
        <line x1="\${pad}" y1="\${zeroY}" x2="\${w - pad}" y2="\${zeroY}" stroke="#232b3e" stroke-dasharray="4 4" />
        <polyline fill="none" stroke="\${stroke}" stroke-width="2" points="\${coords}" />
      </svg>\`;
    }

    document.querySelectorAll(".nav-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        currentView = btn.dataset.view;
        document.querySelectorAll(".nav-btn").forEach((b) => b.classList.toggle("active", b === btn));
        render();
      });
    });

    async function renderOverview() {
      el("view-title").textContent = "Overview";
      el("view-sub").textContent = "Separated shadow evaluations, prospective experiments, live markets, and historical backtests";
      const [d, markets, resMon] = await Promise.all([
        api("/dashboard/overview"),
        api("/dashboard/live-markets").catch(() => ({ total: 0, data: [] })),
        api("/system/resources").catch(() => null)
      ]);
      const s = d.shadowOverview;
      const e8 = d.prospectiveExperiments.exp08;
      const e9 = d.prospectiveExperiments.exp09;
      if (d.aiStatus) {
        const ab = el("ai-mode-badge");
        ab.textContent = "AI: " + d.aiStatus.mode;
        ab.className = "badge " + (d.aiStatus.deepseekConfigured ? "ok" : "warn");
      }
      el("content").innerHTML = \`
        \${!d.databaseAvailable ? '<div class="banner" style="border-color:#7f1d1d;background:#220b0b;color:#fca5a5;">DATABASE UNAVAILABLE: Core telemetry could not be loaded ('+esc((d.degradedReasons||[]).join(", "))+'). Displayed counts are fallback zeros.</div>' : (d.degraded ? '<div class="banner">DEGRADED TELEMETRY: Partial query failures ('+esc((d.degradedReasons||[]).join(", "))+').</div>' : '')}
        <div class="banner">Dataset Separation Enforced: Historical backtests, EXP-08, EXP-09, and shadow evaluations are never combined into a single performance figure. Actual user account exposure is unknown.</div>
        <div class="grid">
          <div class="card"><h3>Shadow Signals</h3><div class="metric">\${esc(s.totalGenerated)}</div><div class="sub">Active: \${s.active} | Pending: \${s.pending} | Resolved: \${s.resolved}</div></div>
          <div class="card"><h3>Cancelled / Expired</h3><div class="metric">\${esc(s.cancelled)} / \${esc(s.expired)}</div><div class="sub">Rejected Setups: \${esc(s.rejectedSetups)}</div></div>
          <div class="card"><h3>EXP-09 (HTF-A2-BFG)</h3><div class="metric">\${esc(e9.state)}</div><div class="sub">Hash: <code>\${esc(e9.configurationHash || "—")}</code> | Signals: \${e9.totalSignals} (Pending: \${e9.pendingOutcomes})</div></div>
          <div class="card"><h3>EXP-08 (Volatility 1h)</h3><div class="metric">\${esc(e8.state)}</div><div class="sub">Hash: <code>\${esc(e8.configurationHash || "—")}</code> | Signals: \${e8.totalSignals} (Pending: \${e8.pendingOutcomes})</div></div>
          <div class="card"><h3>Live Instruments</h3><div class="metric">\${esc(markets.total)}</div><div class="sub">TONUSDT Disabled | Backtests: \${esc(d.historicalBacktests.totalRuns)}</div></div>
          <div class="card"><h3>Open System Alerts</h3><div class="metric">\${esc(d.openAlertsCount)}</div><div class="sub">AI Mode: \${esc(d.aiStatus?.mode || "DETERMINISTIC_FALLBACK")}\${d.aiStatus?.auditSummary ? " | Runs: " + esc(d.aiStatus.auditSummary.totalRuns) + " (Fallback: " + esc(d.aiStatus.auditSummary.fallbackRuns) + ", $" + esc(d.aiStatus.auditSummary.totalEstimatedCostUsd) + ")" : ""}</div></div>
          <div class="card"><h3>Host Resources</h3><div class="metric">\${esc(resMon ? resMon.pressureState : "UNKNOWN")}</div><div class="sub">\${resMon ? "Avail RAM: " + resMon.host.availMemMb + " MB | Free Swap: " + resMon.host.freeSwapMb + " MB | Disk: " + resMon.host.diskFreeGb + " GB" : "Resource telemetry unavailable"}</div></div>
        </div>
        <div class="split">
          <div class="card">
            <h3>Live Markets &amp; Candle Freshness</h3>
            \${markets.data.length === 0 ? '<div class="empty">No market instruments loaded.</div>' : '<div class="table-wrap"><table><thead><tr><th>Symbol</th><th>Market</th><th>Provider</th><th>Status</th><th>Latest Close</th></tr></thead><tbody>' + markets.data.slice(0, 14).map(m => '<tr class="clickable" data-sym="'+esc(m.symbol)+'"><td><strong>'+esc(m.symbol)+'</strong></td><td>'+esc(m.market)+'</td><td>'+esc(m.provider)+'</td><td>'+(m.enabled && m.available ? '<span class="badge ok">ACTIVE</span>' : '<span class="badge danger">DISABLED</span>')+'</td><td>'+esc(m.freshness && m.freshness[0] ? m.freshness[0].timeframe + " @ " + fmtDate(m.freshness[0].latestCloseTime) : "—")+'</td></tr>').join('') + '</tbody></table></div>'}
          </div>
          <div class="card">
            <h3>Data Freshness &amp; Latest Regimes</h3>
            \${d.dataFreshness.length === 0 ? '<div class="empty">No candle freshness rows available.</div>' : '<div class="table-wrap"><table><thead><tr><th>Symbol</th><th>TF</th><th>Latest Close</th></tr></thead><tbody>' + d.dataFreshness.slice(0, 14).map(c => '<tr><td>'+esc(c.symbol)+'</td><td>'+esc(c.timeframe)+'</td><td>'+fmtDate(c.latest || c.latestCloseTime || c.latest_close_time)+'</td></tr>').join('') + '</tbody></table></div>'}
          </div>
        </div>
      \`;
      document.querySelectorAll("tr[data-sym]").forEach((tr) => {
        tr.onclick = () => {
          if (tr.dataset.sym === "TONUSDT") return;
          intelSymbol = tr.dataset.sym;
          currentView = "intelligence";
          document.querySelectorAll(".nav-btn").forEach((b) => b.classList.toggle("active", b.dataset.view === "intelligence"));
          render();
        };
      });
    }

    async function renderScanner() {
      el("view-title").textContent = "Market Scanner & Data Health";
      el("view-sub").textContent = "Per-instrument data freshness, missing candles, historical coverage, provider status, and signal eligibility";
      const [mh, regimes] = await Promise.all([
        api("/dashboard/market-health"),
        api("/intelligence/regimes?limit=100").catch(() => ({ data: [] }))
      ]);
      const regimeBySym = new Map();
      for (const r of (regimes.data || [])) {
        if (r.symbol && !regimeBySym.has(r.symbol)) regimeBySym.set(r.symbol, r);
      }
      el("content").innerHTML = \`
        <div class="grid">
          <div class="card"><h3>Total Instruments</h3><div class="metric">\${esc(mh.total)}</div><div class="sub">Eligible for Signal Gen: \${esc(mh.eligibleCount)}</div></div>
          <div class="card"><h3>Crypto Freshness SLO</h3><div class="metric">\${mh.freshnessSlo?.sloMet ? "PASS" : "FAIL"}</div><div class="sub">\${esc(mh.freshnessSlo?.freshChecks ?? 0)} / \${esc(mh.freshnessSlo?.totalChecks ?? 0)} checks (&lt;= 2 periods)</div></div>
          <div class="card"><h3>Binance USD-M</h3><div class="metric">\${esc((mh.providers?.binance_usdm?.status || "ok").toUpperCase())}</div><div class="sub">Crypto Perpetuals (TONUSDT disabled)</div></div>
          <div class="card"><h3>Twelve Data</h3><div class="metric">\${esc((mh.providers?.twelve_data?.status || "unconfigured").toUpperCase())}</div><div class="sub">\${esc(mh.providers?.twelve_data?.details?.state || "unconfigured")}</div></div>
        </div>
        <div class="card" style="margin-bottom:16px">
          <h3>Per-Symbol Per-Timeframe Crypto Freshness Matrix (SLO: &lt;= 2 candle periods)</h3>
          \${(mh.data || []).filter(m => m.provider === "binance_usdm" && m.enabled && m.available).length === 0 ? '<div class="empty">No active crypto instruments.</div>' : '<div class="table-wrap"><table><thead><tr><th>Symbol</th><th>1m</th><th>5m</th><th>15m</th><th>1h</th><th>4h</th><th>1d</th></tr></thead><tbody>' + mh.data.filter(m => m.provider === "binance_usdm" && m.enabled && m.available).map(m => {
            const limits = { "1m": 120, "5m": 600, "15m": 1800, "1h": 7200, "4h": 28800, "1d": 172800 };
            const cell = (tf) => {
              const t = (m.timeframes || []).find(x => x.timeframe === tf);
              if (!t || t.dataAgeSeconds === null || t.dataAgeSeconds === undefined) return '<td><span class="badge danger">MISS</span></td>';
              const ok = t.dataAgeSeconds <= limits[tf];
              const ageTxt = t.dataAgeSeconds < 60 ? t.dataAgeSeconds + 's' : t.dataAgeSeconds < 3600 ? Math.round(t.dataAgeSeconds / 60) + 'm' : Math.round(t.dataAgeSeconds / 3600) + 'h';
              return '<td><span class="badge ' + (ok ? 'ok' : 'danger') + '">' + esc(ageTxt) + '</span></td>';
            };
            return '<tr><td><strong>' + esc(m.symbol) + '</strong></td>' + ["1m","5m","15m","1h","4h","1d"].map(cell).join('') + '</tr>';
          }).join('') + '</tbody></table></div>'}
        </div>
        <div class="card">
          <h3>Instrument Coverage &amp; Readiness (Click row to inspect Market Intelligence)</h3>
          \${(mh.data || []).length === 0 ? '<div class="empty">No market instruments loaded.</div>' : '<div class="table-wrap"><table><thead><tr><th>Symbol</th><th>Market</th><th>Provider</th><th>Provider Status</th><th>1h Quality</th><th>1h Candles</th><th>Missing Est</th><th>Data Age</th><th>Regime</th><th>Signal Eligible</th><th>Last Update</th></tr></thead><tbody>' + mh.data.map(m => {
            const tf1h = (m.timeframes || []).find(t => t.timeframe === "1h") || (m.timeframes || [])[0] || {};
            const reg = regimeBySym.get(m.symbol);
            const ageTxt = tf1h.dataAgeSeconds !== null && tf1h.dataAgeSeconds !== undefined ? (tf1h.dataAgeSeconds < 60 ? tf1h.dataAgeSeconds + "s" : Math.round(tf1h.dataAgeSeconds / 60) + "m") : "—";
            return '<tr class="clickable" data-sym="'+esc(m.symbol)+'">' +
              '<td><strong>'+esc(m.symbol)+'</strong></td>' +
              '<td>'+esc(m.market)+'</td>' +
              '<td>'+esc(m.provider)+'</td>' +
              '<td><span class="badge '+(m.providerStatus==="healthy"?"ok":m.providerStatus==="degraded"?"warn":"danger")+'">'+esc(m.providerStatus)+'</span></td>' +
              '<td><span class="badge '+(tf1h.qualityState==="HEALTHY"?"ok":tf1h.qualityState==="DELAYED"?"warn":"danger")+'">'+esc(tf1h.qualityState || "UNAVAILABLE")+'</span></td>' +
              '<td>'+esc(tf1h.candleCount ?? 0)+'</td>' +
              '<td>'+esc(tf1h.missingCandlesEstimate ?? 0)+'</td>' +
              '<td>'+esc(ageTxt)+'</td>' +
              '<td>'+esc(reg?.regime || "—")+'</td>' +
              '<td>'+(m.eligibleForSignalGeneration ? '<span class="badge ok">ELIGIBLE</span>' : '<span class="badge danger">BLOCKED</span>')+'</td>' +
              '<td>'+fmtDate(m.lastSuccessfulUpdate)+'</td>' +
            '</tr>';
          }).join('') + '</tbody></table></div>'}
        </div>
      \`;
      document.querySelectorAll("tr[data-sym]").forEach((tr) => {
        tr.onclick = () => {
          if (tr.dataset.sym === "TONUSDT") return;
          intelSymbol = tr.dataset.sym;
          currentView = "intelligence";
          document.querySelectorAll(".nav-btn").forEach((b) => b.classList.toggle("active", b.dataset.view === "intelligence"));
          render();
        };
      });
    }

    async function renderSignals(filters = {}) {
      el("view-title").textContent = "Signal Explorer";
      el("view-sub").textContent = "Evidence-ranked hypothetical signals (click any row for 15-dimension deterministic reasoning & AI explanation)";
      const limit = Number(filters.limit || 25);
      const offset = Number(filters.offset || 0);
      const qs = new URLSearchParams();
      Object.entries({ ...filters, limit, offset }).forEach(([k, v]) => { if (v !== undefined && v !== "") qs.set(k, v); });
      const res = await api("/dashboard/signals?" + qs.toString());
      el("content").innerHTML = \`
        <div class="filters">
          <input id="f-search" placeholder="Search symbol/key/regime..." value="\${esc(filters.search || "")}" />
          <input id="f-strat" placeholder="Strategy key..." value="\${esc(filters.strategy || "")}" />
          <input id="f-regime" placeholder="Regime..." value="\${esc(filters.regime || "")}" />
          <input id="f-from" type="date" title="From UTC date" value="\${esc((filters.from || "").slice(0, 10))}" />
          <input id="f-to" type="date" title="To UTC date" value="\${esc((filters.to || "").slice(0, 10))}" />
          <select id="f-dir"><option value="">All Directions</option><option value="LONG" \${filters.direction==="LONG"?"selected":""}>LONG</option><option value="SHORT" \${filters.direction==="SHORT"?"selected":""}>SHORT</option></select>
          <select id="f-tf"><option value="">All TF</option><option value="15m" \${filters.timeframe==="15m"?"selected":""}>15m</option><option value="1h" \${filters.timeframe==="1h"?"selected":""}>1h</option><option value="4h" \${filters.timeframe==="4h"?"selected":""}>4h</option><option value="1d" \${filters.timeframe==="1d"?"selected":""}>1d</option></select>
          <select id="f-out"><option value="">All Outcomes</option><option value="PENDING" \${filters.outcome==="PENDING"?"selected":""}>PENDING</option><option value="PENDING_OUTCOME" \${filters.outcome==="PENDING_OUTCOME"?"selected":""}>PENDING_OUTCOME</option><option value="WIN" \${filters.outcome==="WIN"?"selected":""}>WIN</option><option value="LOSS" \${filters.outcome==="LOSS"?"selected":""}>LOSS</option></select>
          <select id="f-ds"><option value="">All Datasets</option><option value="SHADOW_EVALUATION" \${filters.datasetType==="SHADOW_EVALUATION"?"selected":""}>SHADOW_EVALUATION</option><option value="PROSPECTIVE_SHADOW" \${filters.datasetType==="PROSPECTIVE_SHADOW"?"selected":""}>PROSPECTIVE_SHADOW</option><option value="REJECTED_CANDIDATE" \${filters.datasetType==="REJECTED_CANDIDATE"?"selected":""}>REJECTED_CANDIDATE</option></select>
          <select id="f-sort"><option value="newest" \${(filters.sortBy||"newest")==="newest"?"selected":""}>Newest</option><option value="oldest" \${filters.sortBy==="oldest"?"selected":""}>Oldest</option><option value="rr_desc" \${filters.sortBy==="rr_desc"?"selected":""}>Highest R:R</option><option value="rank" \${filters.sortBy==="rank"?"selected":""}>Evidence Rank</option></select>
          <button class="action" id="f-apply">Filter</button>
        </div>
        <div class="card">
          <h3>Signals (\${esc(res.total)} total\${res.total > 0 ? " | showing " + esc(offset + 1) + "–" + esc(Math.min(offset + limit, res.total)) : ""})</h3>
          \${res.data.length === 0 ? '<div class="empty">No signals match the current filters.</div>' : \`
            <div class="table-wrap"><table>
              <thead><tr><th>Rank</th><th>Signal Key</th><th>Dataset</th><th>Instrument</th><th>Strategy</th><th>Dir</th><th>TF</th><th>Entry</th><th>Stop</th><th>TP1</th><th>R:R</th><th>Lifecycle</th><th>Outcome</th><th>Created</th></tr></thead>
              <tbody>
                \${res.data.map(s => \`<tr class="clickable" data-key="\${esc(s.id)}">
                  <td><code>\${s.evidenceRank ? "#" + esc(s.evidenceRank) : "—"}</code></td>
                  <td><code>\${esc(String(s.signalKey).slice(0, 20))}</code></td>
                  <td>\${esc(s.datasetType)}</td>
                  <td><strong>\${esc(s.instrument)}</strong></td>
                  <td>\${esc(s.strategy)}</td>
                  <td>\${esc(s.direction)}</td>
                  <td>\${esc(s.timeframe)}</td>
                  <td>\${esc(s.entryPrice ?? "—")}</td>
                  <td>\${esc(s.stopLoss ?? "—")}</td>
                  <td>\${esc(s.target1 ?? "—")}</td>
                  <td>\${esc(s.rewardRisk ?? "—")}</td>
                  <td>\${esc(s.lifecycle)}</td>
                  <td>\${esc(s.outcomeStatus)}</td>
                  <td>\${fmtDate(s.createdAt)}</td>
                </tr>\`).join("")}
              </tbody>
            </table></div>
          \`}
          <div class="filters" style="margin-top:10px;margin-bottom:0;">
            <button class="action" id="p-prev" \${offset<=0?"disabled":""}>← Prev</button>
            <button class="action" id="p-next" \${offset+limit>=res.total?"disabled":""}>Next →</button>
          </div>
        </div>
      \`;
      const readFilters = (nextOffset = 0) => ({
        search: el("f-search").value,
        strategy: el("f-strat").value,
        regime: el("f-regime").value,
        from: el("f-from").value ? el("f-from").value + "T00:00:00.000Z" : "",
        to: el("f-to").value ? el("f-to").value + "T23:59:59.999Z" : "",
        direction: el("f-dir").value,
        timeframe: el("f-tf").value,
        outcome: el("f-out").value,
        datasetType: el("f-ds").value,
        sortBy: el("f-sort").value,
        limit,
        offset: nextOffset
      });
      el("f-apply").onclick = () => renderSignals(readFilters(0));
      el("p-prev").onclick = () => { if (offset > 0) renderSignals(readFilters(Math.max(0, offset - limit))); };
      el("p-next").onclick = () => { if (offset + limit < res.total) renderSignals(readFilters(offset + limit)); };
      document.querySelectorAll("tr.clickable").forEach((tr) => {
        tr.onclick = () => renderSignalDetail(tr.dataset.key);
      });
    }

    function svgPriceLevelChart(candles, entry, stopLoss, targets) {
      if (!candles || candles.length < 2) {
        return '<div class="empty">Price history unavailable for chart.</div>';
      }
      const w = 560, h = 160, pad = 16;
      const closes = candles.map((c) => Number(c.close));
      const allVals = [...closes, ...(entry ? [Number(entry)] : []), ...(stopLoss ? [Number(stopLoss)] : []), ...(targets || []).map(Number)].filter(Number.isFinite);
      const minY = Math.min(...allVals), maxY = Math.max(...allVals);
      const spanY = maxY - minY || 1;
      const yOf = (v) => (h - pad - ((Number(v) - minY) / spanY) * (h - pad * 2)).toFixed(1);
      const coords = closes.map((c, i) => (pad + (i / Math.max(1, closes.length - 1)) * (w - pad * 2)).toFixed(1) + "," + yOf(c)).join(" ");
      const hline = (val, color, label) => val ? \`<line x1="\${pad}" y1="\${yOf(val)}" x2="\${w - pad}" y2="\${yOf(val)}" stroke="\${color}" stroke-dasharray="4 3" /><text x="\${pad + 4}" y="\${Number(yOf(val)) - 3}" fill="\${color}" font-size="10">\${esc(label)}: \${esc(val)}</text>\` : "";
      return \`<svg class="chart" viewBox="0 0 \${w} \${h}" preserveAspectRatio="none">
        <polyline fill="none" stroke="#38bdf8" stroke-width="2" points="\${coords}" />
        \${hline(entry, "#e2e8f0", "Entry")}
        \${hline(stopLoss, "#ef4444", "SL")}
        \${hline((targets || [])[0], "#22c55e", "TP1")}
      </svg>\`;
    }

    async function renderSignalDetail(key) {
      el("view-title").textContent = "Signal Detail";
      el("view-sub").textContent = "15-dimension deterministic evidence, price history, preserved levels & AI explanation";
      const d = await api("/dashboard/signals/" + encodeURIComponent(key));
      const sig = d.signal || {};
      const exp = sig.explanation || {};
      const snap = d.snapshot || {};
      const ai = d.aiExplanation?.explanation || null;
      const levels = sig.preservedLevels || {};
      const sym = sig.symbol || sig.instrument;
      const tf = sig.timeframe || "1h";
      const prov = sym && String(sym).includes("_") ? "twelve_data" : "binance_usdm";
      const candleRes = sym ? await api("/instruments/" + encodeURIComponent(prov) + "/" + encodeURIComponent(sym) + "/candles?timeframe=" + encodeURIComponent(tf) + "&limit=60").catch(() => ({ data: [] })) : { data: [] };
      const entryVal = levels.entry ?? sig.entryPrice;
      const stopVal = levels.stopLoss ?? sig.stopLossPrice;
      const targetVals = levels.targets ?? (sig.targetPrice ? [sig.targetPrice] : []);
      const dims = [
        ["1. Instrument / TF / Dir", [sig.symbol || sig.instrument, sig.timeframe, sig.direction].filter(Boolean).join(" / ") || "—"],
        ["2. Strategy", sig.strategyKey || sig.strategy || "—"],
        ["3. Entry / Stop / Targets", JSON.stringify({ entry: entryVal, stop: stopVal, targets: targetVals })],
        ["4. Costed Reward:Risk", JSON.stringify(exp.costedRewardRisk ?? sig.rewardRisk ?? "—")],
        ["5. Market Regime v2", exp.regime || snap.regimeV2?.primaryRegime || snap.regime?.primary || "—"],
        ["6. MTF Bias (15m/1h/4h/1d)", exp.mtfBias || snap.multiTimeframe?.alignment || "—"],
        ["7. Market Structure", JSON.stringify(snap.primaryStructure || snap.structure || "—")],
        ["8. Liquidity / FVG / Zones", JSON.stringify(snap.liquidity || "—")],
        ["9. Candlestick Patterns", JSON.stringify(snap.candlesticks || "—")],
        ["10. Volatility Regime", JSON.stringify(snap.volatility || "—")],
        ["11. Cross-Market Context", JSON.stringify(snap.crossMarket || "—")],
        ["12. News / Event Risk", JSON.stringify(snap.newsEvents || "—")],
        ["13. Knowledge Citations", JSON.stringify(exp.knowledgeCitations || [])],
        ["14. Contradictory Evidence", JSON.stringify(exp.contradictorySignals || [])],
        ["15. Hard Blockers / Lifecycle", JSON.stringify({ hardBlockers: sig.hardBlockers || [], lifecycle: sig.lifecycleState || sig.outcomeStatus })]
      ];
      el("content").innerHTML = \`
        <button class="action" id="back-signals" style="margin-bottom:12px;">← Back to Signals</button>
        <div class="card" style="margin-bottom:12px;">
          <h3>Price History &amp; Hypothetical Risk Levels (\${esc(sym || "—")} / \${esc(tf)})</h3>
          \${svgPriceLevelChart(candleRes.data || [], entryVal, stopVal, targetVals)}
        </div>
        <div class="split">
          <div class="card">
            <h3>AI Explanation \${ai ? (ai.usedFallback ? '<span class="badge warn">DETERMINISTIC FALLBACK</span>' : '<span class="badge ok">DEEPSEEK LIVE</span>') : ''}</h3>
            \${ai ? '<div class="kv"><div class="k">Provider</div><div class="v">'+esc(ai.providerKey)+'</div><div class="k">Summary</div><div class="v">'+esc(ai.summary)+'</div><div class="k">Bias / Confidence</div><div class="v">'+esc(ai.directionalBias || "—")+' / '+esc(ai.confidence ?? "—")+'</div><div class="k">Invalidation</div><div class="v">'+esc((ai.invalidationConditions || []).join("; ") || "—")+'</div></div>' : '<div class="empty">AI explanation unavailable for this record.</div>'}
          </div>
          <div class="card">
            <h3>Lifecycle Transitions (Deterministic Audit Trail)</h3>
            \${(d.transitions && d.transitions.length)
              ? '<div class="table-wrap"><table><thead><tr><th>Timestamp</th><th>Transition</th><th>Reason</th></tr></thead><tbody>' + d.transitions.map((t) => '<tr><td>' + esc(fmtDate(t.transitionTimestamp || t.timestamp || t.createdAt)) + '</td><td><code>' + esc((t.fromState || "NONE") + " → " + (t.toState || "UNKNOWN")) + '</code></td><td>' + esc(t.trigger || t.reason || "—") + '</td></tr>').join("") + '</tbody></table></div>'
              : '<div class="empty">No lifecycle transition records for this entry.</div>'}
          </div>
        </div>
        <div class="card">
          <h3>15-Dimension Deterministic Reasoning Matrix (\${esc(d.datasetType)})</h3>
          <div class="kv">\${dims.map(([k, v]) => '<div class="k">' + esc(k) + '</div><div class="v">' + esc(v) + '</div>').join("")}</div>
        </div>
        <div class="card" style="margin-top:12px;">
          <h3>Raw Grounded Signal &amp; Snapshot</h3>
          <pre>\${esc(JSON.stringify({ signal: d.signal, snapshot: d.snapshot }, null, 2))}</pre>
        </div>
      \`;
      el("back-signals").onclick = () => renderSignals({});
    }

    async function renderStrategies() {
      el("view-title").textContent = "Strategies";
      el("view-sub").textContent = "Read-only strategy registry & validation status (approval/activation disabled)";
      const res = await api("/dashboard/strategies");
      el("content").innerHTML = \`
        <div class="banner">All strategies remain disabled and unapproved (<code>autoApproveAllowed=false</code>). No automated activation is permitted.</div>
        <div class="card">
          <div class="table-wrap"><table>
            <thead><tr><th>Strategy ID</th><th>Category</th><th>Timeframes</th><th>Dir</th><th>Enabled</th><th>Approved</th><th>Eligibility</th><th>Historical Status</th><th>Prospective</th><th>Maturity</th></tr></thead>
            <tbody>
              \${res.data.map(s => \`<tr class="clickable" data-sid="\${esc(s.id)}">
                <td><code>\${esc(s.id)}</code></td>
                <td>\${esc(s.category)}</td>
                <td>\${esc((s.supportedTimeframes || []).join(", "))}</td>
                <td>\${esc(s.direction)}</td>
                <td>\${s.enabled ? "YES" : "NO"}</td>
                <td>\${s.approved ? "YES" : "NO"}</td>
                <td><span class="badge \${s.authoritativeEligibilityStatus === "QUALIFIED" ? "ok" : s.authoritativeEligibilityStatus === "RETIRED" ? "danger" : s.authoritativeEligibilityStatus === "SHADOW_ONLY" ? "info" : "warn"}">\${esc(s.authoritativeEligibilityStatus || "INSUFFICIENT_EVIDENCE")}</span></td>
                <td>\${esc(s.historicalValidationStatus)}</td>
                <td>\${esc(s.prospectiveValidationStatus)}</td>
                <td>\${esc(s.researchMaturity)}</td>
              </tr>\`).join("")}
            </tbody>
          </table></div>
        </div>
      \`;
      document.querySelectorAll("tr.clickable").forEach((tr) => {
        tr.onclick = () => renderStrategyDetail(tr.dataset.sid);
      });
    }

    async function renderStrategyDetail(id) {
      el("view-title").textContent = "Strategy Detail: " + id;
      const d = await api("/dashboard/strategies/" + encodeURIComponent(id));
      el("content").innerHTML = \`
        <button class="action" id="back-strats" style="margin-bottom:12px;">← Back to Strategies</button>
        <div class="card"><h3>Specification &amp; Qualification History</h3><pre>\${esc(JSON.stringify(d, null, 2))}</pre></div>
      \`;
      el("back-strats").onclick = () => renderStrategies();
    }

    async function renderIntelligence() {
      el("view-title").textContent = "Market Intelligence";
      el("view-sub").textContent = "Live causal MTF (15m/1h/4h/1d) structure, liquidity, regime v2, cross-market, PDF knowledge & news";
      const syms = ["BTCUSDT","ETHUSDT","SOLUSDT","BNBUSDT","XRPUSDT","ADAUSDT","AVAXUSDT","LINKUSDT","DOGEUSDT","EUR_USD","GBP_USD","USD_JPY","XAU_USD"];
      const [liveIntel, kRules, kConflicts] = await Promise.all([
        api("/dashboard/market-intelligence?symbol=" + encodeURIComponent(intelSymbol)),
        api("/knowledge/rules").catch(() => ({ data: [] })),
        api("/knowledge/conflicts").catch(() => ({ data: [] }))
      ]);
      const la = liveIntel.liveAnalysis;
      const snap = la ? la.snapshot : null;
      const aiRes = liveIntel.aiAnalysis || null;
      const aiOut = aiRes?.output || null;
      el("content").innerHTML = \`
        <div class="filters">
          <select id="intel-sym">\${syms.map(s => '<option value="'+s+'" '+(s===intelSymbol?"selected":"")+'>'+s+'</option>').join("")}</select>
          <input id="intel-custom" placeholder="Or type symbol (e.g. BTCUSDT)" value="\${esc(intelSymbol)}" />
          <button class="action" id="intel-load">Analyze Closed Candles</button>
          <span class="badge">Provider: \${esc(liveIntel.provider)}</span>
          <span class="badge">Market: \${esc(liveIntel.market)}</span>
          \${la ? '<span class="badge ok">Evaluated @ '+fmtDate(la.evaluatedAt)+' ('+esc(la.primaryTimeframe)+')</span>' : '<span class="badge warn">Insufficient closed candles</span>'}
        </div>
        \${la ? \`
          <div class="card" style="margin-bottom:12px;">
            <h3>AI Market Commentary \${aiRes ? (aiRes.usedFallback ? '<span class="badge warn">DETERMINISTIC FALLBACK</span>' : '<span class="badge ok">DEEPSEEK LIVE</span>') + (aiRes.cached ? ' <span class="badge info">CACHED</span>' : '') : ''}</h3>
            \${aiOut ? '<div class="kv"><div class="k">Summary</div><div class="v">'+esc(aiOut.market_summary)+'</div><div class="k">Directional Context</div><div class="v">'+esc(aiOut.directional_context)+'</div><div class="k">MTF Alignment</div><div class="v">'+esc(aiOut.timeframe_alignment)+'</div><div class="k">Supporting Evidence</div><div class="v">'+esc((aiOut.supporting_evidence || []).join("; ") || "—")+'</div><div class="k">Conflicting Evidence</div><div class="v">'+esc((aiOut.conflicting_evidence || []).join("; ") || "None")+'</div><div class="k">Risks / Invalidation</div><div class="v">'+esc([...(aiOut.risks || []), ...(aiOut.invalidation_conditions || [])].join("; ") || "—")+'</div></div>' : '<div class="empty">AI market commentary unavailable.</div>'}
          </div>
          <div class="split">
            <div class="card">
              <h3>Market Regime v2 &amp; Trend Diagnostics</h3>
              <pre>\${esc(JSON.stringify({ regime: snap?.regimeV2 || snap?.regime, trendDiagnostics: la.trendDiagnostics, btcRegime4h: la.btcRegime4h }, null, 2))}</pre>
            </div>
            <div class="card">
              <h3>Market Structure, Support/Resistance &amp; Liquidity</h3>
              <pre>\${esc(JSON.stringify({ supportResistance: la.supportResistance, primaryStructure: snap?.primaryStructure, liquidity: snap?.liquidity, candlesticks: snap?.candlesticks }, null, 2))}</pre>
            </div>
            <div class="card">
              <h3>Multi-Timeframe (15m / 1h / 4h / 1d) &amp; Cross-Market</h3>
              <pre>\${esc(JSON.stringify({ multiTimeframe: snap?.multiTimeframe, crossMarket: snap?.crossMarket, volatility: snap?.volatility }, null, 2))}</pre>
            </div>
            <div class="card">
              <h3>PDF Knowledge Rules &amp; Validated News / Events</h3>
              <pre>\${esc(JSON.stringify({ newsCount: (liveIntel.news || []).length, economicEventsCount: (liveIntel.economicEvents || []).length, news: (liveIntel.news || []).slice(0, 4), economicEvents: (liveIntel.economicEvents || []).slice(0, 4), knowledgeRules: (kRules.data || kRules).slice(0, 5), knowledgeConflicts: kConflicts.data || kConflicts }, null, 2))}</pre>
            </div>
          </div>
        \` : '<div class="card"><div class="empty">No live candle analysis available for ' + esc(intelSymbol) + '.</div></div>'}
      \`;
      el("intel-sym").onchange = () => { intelSymbol = el("intel-sym").value; renderIntelligence(); };
      el("intel-load").onclick = () => {
        const val = (el("intel-custom").value || el("intel-sym").value || "BTCUSDT").trim().toUpperCase();
        if (val === "TONUSDT") { alert("TONUSDT is disabled and unavailable."); return; }
        intelSymbol = val;
        renderIntelligence();
      };
    }

    async function renderAnalytics() {
      el("view-title").textContent = "Performance & Risk Analytics";
      el("view-sub").textContent = "Authoritative outcome-v3 & cluster-risk analytics (historical vs prospective separated)";
      const [perf, risk, sigs] = await Promise.all([
        api("/analytics/performance"),
        api("/analytics/risk"),
        api("/dashboard/signals?datasetType=SHADOW_EVALUATION&limit=100").catch(() => ({ data: [] }))
      ]);
      const resolvedPts = [];
      let cumR = 0;
      for (const s of (sigs.data || []).slice().reverse()) {
        if (s.netR !== null && s.netR !== undefined && s.outcomeStatus !== "PENDING" && s.outcomeStatus !== "AMBIGUOUS") {
          cumR += Number(s.netR);
          resolvedPts.push({ y: cumR });
        }
      }
      el("content").innerHTML = \`
        <div class="banner">\${esc(perf.separationPolicy)} Actual user account exposure is unknown.</div>
        <div class="split">
          <div class="card">
            <h3>Cumulative Resolved Net R (Shadow Evaluations)</h3>
            \${svgLineChart(resolvedPts, "Shadow Net R")}
            <div class="sub">Resolved trades: \${esc(perf.shadowEvaluations.resolvedTrades)} | Pending: \${esc(perf.shadowEvaluations.pendingOrUnresolved)}</div>
          </div>
          <div class="card"><h3>Prospective Shadow Performance (EXP-08 vs EXP-09)</h3><pre>\${esc(JSON.stringify(perf.prospectiveExperiments, null, 2))}</pre></div>
          <div class="card"><h3>Shadow Evaluations &amp; Historical Backtests</h3><pre>\${esc(JSON.stringify({ shadowEvaluations: perf.shadowEvaluations, historicalBacktestsCount: perf.historicalBacktests.totalRuns }, null, 2))}</pre></div>
          <div class="card"><h3>Hypothetical Portfolio Risk &amp; Concentration</h3><pre>\${esc(JSON.stringify(risk, null, 2))}</pre></div>
        </div>
      \`;
    }

    async function renderResearch() {
      el("view-title").textContent = "Research Lab";
      el("view-sub").textContent = "Historical backtests, walk-forward robustness, hypotheses & promotion gates";
      const [hyps, promos, backtests, robust] = await Promise.all([
        api("/research/hypotheses").catch(() => ({ data: [] })),
        api("/research/promotion/decisions").catch(() => ({ data: [] })),
        api("/backtests").catch(() => ({ data: [] })),
        api("/research/robustness-summary").catch(() => null)
      ]);
      el("content").innerHTML = \`
        <div class="split">
          <div class="card"><h3>Historical Backtest Runs</h3><pre>\${esc(JSON.stringify(backtests.data || backtests, null, 2))}</pre></div>
          <div class="card"><h3>Walk-Forward &amp; Robustness Summary</h3><pre>\${esc(JSON.stringify(robust, null, 2))}</pre></div>
          <div class="card"><h3>Promotion Decisions</h3><pre>\${esc(JSON.stringify(promos.data || promos, null, 2))}</pre></div>
          <div class="card"><h3>Registered Hypotheses</h3><pre>\${esc(JSON.stringify(hyps.data || hyps, null, 2))}</pre></div>
        </div>
      \`;
    }

    async function renderExperiments() {
      el("view-title").textContent = "Experiments Center";
      el("view-sub").textContent = "Isolated forward-shadow experiments (EXP-08 & EXP-09 strictly separated)";
      const [exps, e9Status, e9Perf, e9Sigs, e8Status, e8Perf, e8Sigs] = await Promise.all([
        api("/research/forward-shadow/experiments").catch(() => ({ data: [] })),
        api("/research/forward-shadow/experiments/EXP-09-HTF-A2-BFG-SHADOW-V1/status").catch(() => null),
        api("/research/forward-shadow/experiments/EXP-09-HTF-A2-BFG-SHADOW-V1/performance").catch(() => null),
        api("/research/forward-shadow/experiments/EXP-09-HTF-A2-BFG-SHADOW-V1/signals").catch(() => ({ data: [] })),
        api("/research/forward-shadow/experiments/EXP-08-FORWARD-SHADOW-V1/status").catch(() => null),
        api("/research/forward-shadow/experiments/EXP-08-FORWARD-SHADOW-V1/performance").catch(() => null),
        api("/research/forward-shadow/experiments/EXP-08-FORWARD-SHADOW-V1/signals").catch(() => ({ data: [] }))
      ]);
      const nextCronUtc = (stepHours) => {
        const d = new Date();
        const curH = d.getUTCHours();
        const curM = d.getUTCMinutes();
        let nextH = Math.floor(curH / stepHours) * stepHours;
        if (curH % stepHours !== 0 || curM >= 2) nextH += stepHours;
        const n = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), nextH, 2, 0));
        return n.toISOString().replace("T", " ").slice(0, 19) + "Z";
      };
      const expCard = (title, st, perf, stepHours, sigs) => {
        const exp = st?.experiment || {};
        const rows = [
          ["Experiment ID", exp.experimentId || "—"],
          ["State", exp.state || "—"],
          ["Config Hash", exp.configurationHash || "—"],
          ["Started At", fmtDate(exp.startedAt)],
          ["Last Ingestion", fmtDate(exp.lastIngestionAt)],
          ["Last Evaluation", fmtDate(exp.lastEvaluationAt)],
          ["Last Reconciliation", fmtDate(exp.lastReconciliationAt)],
          ["Next Scheduled Cycle", nextCronUtc(stepHours)],
          ["Prospective Signals", String(perf?.totalSignals ?? (sigs || []).length ?? 0)],
          ["Pending Outcomes", String(perf?.pendingOutcomes ?? 0)],
          ["Resolved Outcomes", String(perf?.resolvedTrades ?? 0)],
          ["Last Error", exp.lastError || "None"]
        ];
        return '<div class="card"><h3>'+esc(title)+'</h3><div class="kv">' + rows.map(([k, v]) => '<div class="k">'+esc(k)+'</div><div class="v">'+esc(v)+'</div>').join('') + '</div></div>';
      };
      el("content").innerHTML = \`
        <div class="banner">PROSPECTIVE SHADOW MONITORING: EXP-09-HTF-A2-BFG-SHADOW-V1 (hash f97254aabcaeb0b8) requires closed candles with openTime &gt;= startedAt and is NOT statistically qualified yet. EXP-08 and EXP-09 are never combined.</div>
        <div class="split">
          \${expCard("EXP-09-HTF-A2-BFG-SHADOW-V1 (4h/1d Short)", e9Status, e9Perf, 4, e9Sigs.data || e9Sigs)}
          \${expCard("EXP-08-FORWARD-SHADOW-V1 (1h Volatility Long)", e8Status, e8Perf, 1, e8Sigs.data || e8Sigs)}
        </div>
        <div class="card" style="margin-top:12px;"><h3>All Forward Experiments</h3><pre>\${esc(JSON.stringify(exps.data || exps, null, 2))}</pre></div>
      \`;
    }

    async function renderNotifications() {
      el("view-title").textContent = "Notification Center";
      el("view-sub").textContent = "In-app system alerts, shadow cycle status & experiment audit logs";
      const res = await api("/notifications");
      el("content").innerHTML = \`
        <div class="banner">In-App Notifications Only — Production Telegram Trading Alerts Disabled. Delivery Backlog: Pending=\${res.deliveryBacklog.pending}, Failed=\${res.deliveryBacklog.failed}</div>
        <div class="card">
          \${res.data.length === 0 ? '<div class="empty">No notifications or alerts recorded.</div>' : '<div class="table-wrap"><table><thead><tr><th>Timestamp</th><th>Source</th><th>Category</th><th>Severity</th><th>Message</th><th>Status</th></tr></thead><tbody>' + res.data.map(n => '<tr><td>'+fmtDate(n.timestamp)+'</td><td><code>'+esc(n.source)+'</code></td><td>'+esc(n.category)+'</td><td>'+esc(n.severity)+'</td><td>'+esc(n.message)+'</td><td>'+(n.resolved?'RESOLVED':'OPEN')+'</td></tr>').join('') + '</tbody></table></div>'}
        </div>
      \`;
    }

    async function renderSettings() {
      el("view-title").textContent = "System Monitoring & Safety Settings";
      el("view-sub").textContent = "Worker heartbeats, provider status, AI audit usage, host resources & safety invariants";
      const [health, ov, resMon] = await Promise.all([
        api("/system/health"),
        api("/dashboard/overview").catch(() => null),
        api("/system/resources").catch(() => null)
      ]);
      const comps = health.components || [];
      el("content").innerHTML = \`
        <div class="grid">
          <div class="card"><h3>System Status</h3><div class="metric">\${esc((health.healthState || health.status || "unknown").toUpperCase())}</div><div class="sub">API: \${esc(health.api)} | tradingExecution=\${esc(health.tradingExecution)}</div></div>
          <div class="card"><h3>AI Audit &amp; Cost</h3><div class="metric">\${esc(ov?.aiStatus?.mode || "UNKNOWN")}</div><div class="sub">\${ov?.aiStatus?.auditSummary ? "Runs: " + ov.aiStatus.auditSummary.totalRuns + " | Live: " + ov.aiStatus.auditSummary.liveRuns + " | Fallback: " + ov.aiStatus.auditSummary.fallbackRuns + " | Cost: $" + ov.aiStatus.auditSummary.totalEstimatedCostUsd : "No AI audit summary"}</div></div>
          <div class="card"><h3>Host Resources</h3><div class="metric">\${esc(resMon?.pressureState || "UNKNOWN")}</div><div class="sub">\${resMon ? "Avail RAM: " + resMon.host.availMemMb + " MB | Free Swap: " + resMon.host.freeSwapMb + " MB | Load: " + (resMon.host.loadAvg || []).join(", ") : "Unavailable"}</div></div>
        </div>
        <div class="card" style="margin-bottom:12px;">
          <h3>Component &amp; Worker Heartbeats</h3>
          \${comps.length === 0 ? '<div class="empty">No component health rows recorded.</div>' : '<div class="table-wrap"><table><thead><tr><th>Component</th><th>Status</th><th>Effective</th><th>Age (s)</th><th>Details</th></tr></thead><tbody>' + comps.map(c => '<tr><td><code>'+esc(c.component)+'</code></td><td>'+esc(c.status)+'</td><td><span class="badge '+(c.effectiveStatus==="ok"?"ok":c.effectiveStatus==="degraded"?"warn":"danger")+'">'+esc(c.effectiveStatus)+'</span></td><td>'+esc(c.ageSeconds)+'</td><td><code>'+esc(JSON.stringify(c.details || {}).slice(0, 140))+'</code></td></tr>').join('') + '</tbody></table></div>'}
        </div>
        <div class="split">
          <div class="card"><h3>AI Providers (5-State Registry)</h3><pre>\${esc(JSON.stringify(ov?.aiStatus?.providers || [], null, 2))}</pre></div>
          <div class="card"><h3>Safety Invariants</h3><pre>\${esc(JSON.stringify({ tradingExecution: false, autoApproveAllowed: false, tonusdtDisabled: true }, null, 2))}</pre></div>
        </div>
      \`;
    }

    async function renderTrackRecord() {
      const d = await api("/dashboard/track-record");
      const tierNames = ["SHADOW", "EXPERIMENTAL", "QUALIFIED"];
      const tierSections = tierNames.map((t) => {
        const list = (d.tiers && d.tiers[t]) || [];
        if (!list.length) {
          return '<div class="card"><h3>' + t + ' Tier</h3><div class="empty">No ' + t + ' signals recorded yet (synthetic/test signals excluded).</div></div>';
        }
        return '<div class="card"><h3>' + t + ' Tier</h3><table class="table"><thead><tr><th>Strategy</th><th>Signals</th><th>Resolved</th><th>Win Rate</th><th>Net R</th><th>Expectancy</th><th>PF</th><th>Max DD</th><th>Warning</th></tr></thead><tbody>' +
          list.map((row) => '<tr><td><strong>' + esc(row.strategyId) + '</strong></td><td>' + row.totalSignals + '</td><td>' + row.resolvedTrades + '</td><td>' + (row.winRatePct === null ? '-' : row.winRatePct + '%') + '</td><td>' + (row.totalNetR === null ? '-' : row.totalNetR + 'R') + '</td><td>' + (row.netExpectancyR === null ? '-' : row.netExpectancyR + 'R') + '</td><td>' + (row.profitFactor === null ? '-' : row.profitFactor) + '</td><td>' + (row.maxDrawdownPct === null ? '-' : row.maxDrawdownPct + '%') + '</td><td>' + (row.sampleSizeWarning ? '<span class="badge warn">LOW SAMPLE n&lt;30</span>' : '<span class="badge ok">OK</span>') + '</td></tr>').join('') +
          '</tbody></table></div>';
      }).join('');
      const rejRows = (d.gateRejections || []).map((r) =>
        '<tr><td>' + fmtDate(r.createdAt) + '</td><td>' + esc(r.strategyId) + '</td><td>' + esc(r.symbol) + '</td><td>' + esc(r.timeframe) + '</td><td>' + esc(r.primaryReason) + '</td><td>' + (r.isSynthetic ? '<span class="badge warn">SYNTHETIC</span>' : 'REAL') + '</td></tr>'
      ).join('');
      const obs = d.observability || {};
      const qualRows = (d.qualificationRegistry || []).map((q) =>
        '<tr><td><strong>' + esc(q.strategyId) + '</strong></td><td><code>' + esc(q.specHash) + '</code></td><td><span class="badge danger">' + esc(q.tierOutcome) + '</span></td><td>' + q.trades + ' (' + q.oosTrades + ')</td><td>' + q.oosPf + '</td><td>' + q.overallPf + '</td><td>' + q.maxDrawdownPct + '%</td><td>[' + (q.clusterCi95 || []).join(', ') + ']</td><td>' + esc((q.failReasons || []).slice(0, 2).join('; ')) + '</td></tr>'
      ).join('');
      el("content").innerHTML =
        '<div class="banner"><strong>Live Hypothetical Track Record (After Costs)</strong> — Synthetic/test signals are strictly excluded from all tier metrics.</div>' +
        '<div class="grid"><div class="card"><h3>Telegram Staging</h3><div class="metric">' + (obs.telegramConfigured ? 'CONFIGURED' : 'DRY-RUN') + '</div><div class="sub">Paused: ' + Boolean(obs.deliveryPaused) + ' | Pending: ' + (obs.outboxPending ?? 0) + ' | Dead-Letter: ' + (obs.outboxDeadLetters ?? 0) + '</div></div>' +
        '<div class="card"><h3>AI Daily Budget</h3><div class="metric">$' + (obs.aiDailySpendUsd ?? 0) + ' / $' + (obs.aiDailyCapUsd ?? 1) + '</div><div class="sub">Deterministic engine authoritative</div></div></div>' +
        tierSections +
        '<div class="card"><h3>DISABLED Tier — Pre-Registered Research Qualification (' + (d.qualificationRegistry || []).length + ')</h3>' +
        (qualRows ? '<div class="table-wrap"><table><thead><tr><th>Strategy</th><th>Hash</th><th>Tier</th><th>Trades (OOS)</th><th>OOS PF</th><th>Overall PF</th><th>Max DD</th><th>Cluster 95% CI</th><th>Fail Reasons</th></tr></thead><tbody>' + qualRows + '</tbody></table></div>' : '<div class="empty">No research qualification artifacts loaded.</div>') +
        '</div>' +
        '<div class="card"><h3>Pre-Send Gate Rejections (' + (d.gateRejections || []).length + ')</h3>' +
        (rejRows ? '<table class="table"><thead><tr><th>Time</th><th>Strategy</th><th>Symbol</th><th>TF</th><th>Reason</th><th>Type</th></tr></thead><tbody>' + rejRows + '</tbody></table>' : '<div class="empty">No pre-send gate rejections recorded.</div>') +
        '</div>';
    }

    async function renderNextgenIntelligence() {
      el("view-title").textContent = "Next-Gen Intelligence";
      el("view-sub").textContent = "Strategy compatibility, signal quality calibration, and continuous validation (HYPOTHETICAL / DISABLED only)";
      const d = await api("/nextgen/intelligence");
      const si = d.strategyIntelligence || {};
      const cv = d.continuousValidation || {};
      const sq = d.signalQuality || {};
      const strategies = si.strategies || [];
      const cvRows = cv.strategies || [];
      const sevCounts = cv.severityCounts || {};

      const stratRows = strategies.map((s) =>
        '<tr><td><strong>' + esc(s.strategyId) + '</strong></td><td><code>' + esc(s.configHash || "—") + '</code></td><td><span class="badge danger">' + esc(s.status || "DISABLED") + '</span></td><td>' + esc(s.qualificationState || "INCONCLUSIVE") + '</td><td>' + (s.oosTrades ?? "—") + '</td><td>' + (s.oosExp20bps ?? "—") + '</td><td>' + (s.overallPf20bps ?? "—") + '</td><td>' + (s.maxDrawdownPct20bps ?? "—") + '%</td><td>' + (s.failedGatesCount ?? 0) + '</td></tr>'
      ).join("");

      const degRows = cvRows.map((c) => {
        const sev = c.severity || "INSUFFICIENT";
        const cls = sev === "HEALTHY" ? "ok" : sev === "WATCH" ? "warn" : sev === "INSUFFICIENT" ? "warn" : "danger";
        const edgeHist = c.edgeHistoryState || (c.qualified ? "PROVEN_EDGE" : "NO_PROVEN_EDGE");
        return '<tr><td><strong>' + esc(c.strategyId) + '</strong></td><td><span class="badge ' + cls + '">' + esc(sev) + '</span></td><td>' + esc(edgeHist) + '</td><td>' + esc(c.recommendedAction || "MONITOR") + '</td><td>' + (c.oosTrades ?? "—") + '</td><td>' + (c.oosExp20bps ?? "—") + '</td><td>' + esc((c.triggers || []).slice(0, 3).join(", ") || "—") + '</td></tr>';
      }).join("");

      el("content").innerHTML =
        '<div class="banner"><strong>HYPOTHETICAL RESEARCH INTELLIGENCE</strong> — tradingExecution=false, autoPromotionAllowed=false, autoRetrainAllowed=false. All strategies below remain DISABLED; CRITICAL/DEGRADED labels reflect historical OOS/backtest metrics (NO_PROVEN_EDGE), not live losses. Actual user account exposure is unknown.</div>' +
        '<div class="grid">' +
          '<div class="card"><h3>Strategies Evaluated</h3><div class="metric">' + esc(si.strategiesCount ?? strategies.length) + '</div><div class="sub">Qualified: ' + esc(si.qualifiedCount ?? 0) + ' | All DISABLED</div></div>' +
          '<div class="card"><h3>Continuous Validation</h3><div class="metric">' + esc(cv.totalStrategiesChecked ?? cvRows.length) + '</div><div class="sub">CRITICAL: ' + esc(sevCounts.CRITICAL ?? 0) + ' | DEGRADED: ' + esc(sevCounts.DEGRADED ?? 0) + ' | WATCH: ' + esc(sevCounts.WATCH ?? 0) + ' | INSUFFICIENT: ' + esc(sevCounts.INSUFFICIENT ?? 0) + ' | HEALTHY: ' + esc(sevCounts.HEALTHY ?? 0) + '</div></div>' +
          '<div class="card"><h3>Calibration Policy</h3><div class="metric">OOS n &ge; 30</div><div class="sub">' + esc(d.calibrationPolicy || "INSUFFICIENT CALIBRATION EVIDENCE") + '</div></div>' +
          '<div class="card"><h3>Signal Quality Snapshot</h3><div class="metric">' + esc((sq.intradayResults || []).length + (sq.swingResults || []).length) + '</div><div class="sub">Updated: ' + fmtDate(sq.evaluatedAt || cv.generatedAt) + '</div></div>' +
        '</div>' +
        '<div class="card"><h3>Strategy Compatibility &amp; Qualification Registry</h3>' +
          (stratRows ? '<div class="table-wrap"><table><thead><tr><th>Strategy</th><th>Hash</th><th>Status</th><th>Qualification</th><th>OOS Trades</th><th>OOS Exp</th><th>Overall PF</th><th>Max DD</th><th>Failed Gates</th></tr></thead><tbody>' + stratRows + '</tbody></table></div>' : '<div class="empty">No strategy compatibility report loaded yet.</div>') +
        '</div>' +
        '<div class="card"><h3>Continuous Validation &amp; Drift Monitor</h3>' +
          (degRows ? '<div class="table-wrap"><table><thead><tr><th>Strategy</th><th>Severity</th><th>Edge History</th><th>Action</th><th>OOS Trades</th><th>OOS Exp</th><th>Triggers</th></tr></thead><tbody>' + degRows + '</tbody></table></div>' : '<div class="empty">No continuous validation report loaded yet. Run scripts/run_nextgen_continuous_validation.py.</div>') +
        '</div>';
    }

    async function renderTradeEvidence() {
      el("view-title").textContent = "Trade Evidence & Cluster Validation";
      el("view-sub").textContent = "Chronological equity replay, trade clustering, and cluster-adjusted confidence intervals (HYPOTHETICAL / DISABLED only)";
      const d = await api("/nextgen/trade-evidence");
      const m = d.manifest || {};
      const rc = d.reconstructionCoverage || {};
      const rcStatus = rc.reconstructionStatusCounts || {};
      const exitRegs = rc.exitRegimeCounts || {};
      const ta = d.trackAExport || {};
      const sm = d.snapshotManifest || {};
      const er = d.excursionReliability || {};
      const ah = d.archiveHealth || {};
      const s1m = d.selective1mReconstruction || {};
      const hrc = d.historicalReplayComparison || {};
      const hrcEvals = hrc.evaluations || [];
      const replays = (d.equityReplay && d.equityReplay.strategies) || [];
      const statsList = (d.clusterStatistics && d.clusterStatistics.strategies) || [];
      const clustersList = (d.clusterAssignments && d.clusterAssignments.strategies) || [];
      const statsMap = Object.fromEntries(statsList.map((s) => [s.strategyId, s]));
      const clusMap = Object.fromEntries(clustersList.map((c) => [c.strategyId, c]));

      const rows = replays.map((r) => {
        const st = statsMap[r.strategyId] || {};
        const oosSt = statsMap[r.strategyId + "::OOS"] || {};
        const cl = clusMap[r.strategyId] || {};
        const ci = st.lowerBound !== null && st.upperBound !== null ? "[" + st.lowerBound + ", " + st.upperBound + "]" : "INSUFFICIENT";
        const oosCi = oosSt.lowerBound !== null && oosSt.upperBound !== null ? "[" + oosSt.lowerBound + ", " + oosSt.upperBound + "]" : "INSUFFICIENT";
        return '<tr><td><strong>' + esc(r.strategyId) + '</strong></td><td><code>' + esc(r.configHash || "—") + '</code></td><td>' + esc(r.inputTradeCount) + ' / ' + esc(r.acceptedTradeCount) + '</td><td>' + esc(oosSt.rawTradeCount ?? "—") + '</td><td>' + esc(cl.timeWindowClusters ?? "—") + ' (nEff ' + esc(st.effectiveSampleSize ?? "—") + ')</td><td>' + esc(r.grossExpectancyR ?? "—") + 'R / ' + esc(r.netExpectancyR ?? "—") + 'R</td><td>' + esc(r.profitFactor ?? "—") + '</td><td>' + esc(r.maxDrawdownPct ?? "—") + '%</td><td><code>' + esc(ci) + '</code></td><td><code>' + esc(oosCi) + '</code></td><td><span class="badge warn">' + esc(st.evidenceStatus || "UNAVAILABLE") + '</span></td></tr>';
      }).join("");

      const sensRows = clustersList.map((c) => {
        const s = c.sensitivity || {};
        const fmtS = (k) => s[k] ? ("nEff=" + (s[k].nEff ?? "—") + " " + JSON.stringify(s[k].ci || [])) : "—";
        return '<tr><td><strong>' + esc(c.strategyId) + '</strong></td><td>' + esc(c.rawTradeCount) + '</td><td>' + esc(c.timeWindowClusters) + '</td><td>' + esc(c.marketEventClusters) + '</td><td>' + esc(c.symbolOverlapClusters) + '</td><td><code>' + esc(fmtS("TIME_WINDOW")) + '</code></td><td><code>' + esc(fmtS("MARKET_EVENT")) + '</code></td></tr>';
      }).join("");

      el("content").innerHTML =
        '<div class="banner"><strong>HYPOTHETICAL TRADE EVIDENCE EXPLORER</strong> — tradingExecution=false, autoPromotionAllowed=false, autoRetrainAllowed=false. Actual user account exposure is unknown. All strategies remain DISABLED.</div>' +
        '<div class="grid">' +
          '<div class="card"><h3>Materialized Strategies</h3><div class="metric">' + esc(m.strategiesMaterialized ?? replays.length) + '</div><div class="sub">Track A: ' + esc(ta.strategiesCount ?? 0) + ' | Raw Trades: ' + esc(m.totalRawTrades ?? 0) + ' | SHA: <code>' + esc(m.tradeEvidenceSha256Prefix || "—") + '</code></div></div>' +
          '<div class="card"><h3>MFE / MAE Coverage</h3><div class="metric">' + esc(rc.mfeCoveragePct ?? "—") + '% / ' + esc(rc.maeCoveragePct ?? "—") + '%</div><div class="sub">Reconstructed: ' + esc(rcStatus.RECONSTRUCTED ?? 0) + ' | Ambiguous: ' + esc(rcStatus.INTRABAR_ORDER_AMBIGUOUS ?? 0) + '</div></div>' +
          '<div class="card"><h3>Exit Regime Coverage</h3><div class="metric">' + esc(rc.exitRegimeCoveragePct ?? "—") + '%</div><div class="sub">UP: ' + esc(exitRegs.TREND_UP ?? 0) + ' | DOWN: ' + esc(exitRegs.TREND_DOWN ?? 0) + ' | RANGE: ' + esc(exitRegs.RANGE ?? 0) + '</div></div>' +
          '<div class="card"><h3>Replay &amp; Bootstrap</h3><div class="metric">' + esc(m.bootstrapIterations ?? 1000) + 'x</div><div class="sub">1% Risk / $100k | Max Open: 5 | Max Same Dir: 2 | Seed: ' + esc(m.bootstrapSeed ?? 42) + '</div></div>' +
        '</div>' +
        '<div class="grid">' +
          '<div class="card"><h3>Snapshot Reliability</h3><div class="metric">' + esc(sm.snapshotStatus || "LEGACY_UNFROZEN") + '</div><div class="sub">ID: <code>' + esc(sm.snapshotId || "—") + '</code> | Candles: ' + esc(sm.totalUniqueCompleteCandles ?? 0) + '</div></div>' +
          '<div class="card"><h3>MFE Reliability (v2)</h3><div class="metric">Exact ' + esc(er.mfeExactPct ?? 0) + '%</div><div class="sub">Bounded: ' + esc(er.mfeBoundedPct ?? 0) + '% | Ambiguous: ' + esc(er.mfeAmbiguousPct ?? 0) + '%</div></div>' +
          '<div class="card"><h3>MAE Reliability (v2)</h3><div class="metric">Exact ' + esc(er.maeExactPct ?? 0) + '%</div><div class="sub">Bounded: ' + esc(er.maeBoundedPct ?? 0) + '% | Ambiguous: ' + esc(er.maeAmbiguousPct ?? 0) + '%</div></div>' +
          '<div class="card"><h3>Bootstrap Reproducibility</h3><div class="metric">PCG32-XSH-RR</div><div class="sub">Spec: boot-v1 | Seed: ' + esc(m.bootstrapSeed ?? 42) + ' | 1000x | TS/Py Parity: EXACT</div></div>' +
        '</div>' +
        '<div class="grid">' +
          '<div class="card"><h3>Archive Health</h3><div class="metric">' + esc(ah.verifiedSnapshots ?? 0) + ' / ' + esc(ah.totalSnapshots ?? 0) + ' Verified</div><div class="sub">Ratio: ' + esc(ah.compressionRatio ?? 0) + 'x | Compressed: ' + esc(((ah.totalCompressedBytes || 0) / (1024 * 1024)).toFixed(1)) + ' MB | Orphans: ' + esc(ah.orphanedCount ?? 0) + '</div></div>' +
          '<div class="card"><h3>Selective 1m Precision</h3><div class="metric">' + esc(s1m.resolvedExactVia1m ?? 0) + ' / ' + esc(s1m.selectedFor1mResolution ?? 0) + ' Exact</div><div class="sub">1m Bars: ' + esc(s1m.oneMinCandlesExamined ?? 0) + ' | Width: ' + esc(s1m.avgUncertaintyWidthBeforeR ?? "—") + 'R &rarr; ' + esc(s1m.avgUncertaintyWidthAfterR ?? "—") + 'R</div></div>' +
          '<div class="card"><h3>Archive-Only Replay</h3><div class="metric">' + esc(hrcEvals.filter((e) => e.reproducibilityStatus === "FULLY_REPRODUCIBLE").length) + ' / ' + esc(hrcEvals.length) + ' Exact</div><div class="sub">Live DB Consulted: ' + esc(String(hrc.liveDatabaseConsulted ?? false)) + '</div></div>' +
        '</div>' +
        '<div class="card"><h3>Chronological Replay &amp; Cluster-Adjusted Statistics</h3>' +
          (rows ? '<div class="table-wrap"><table><thead><tr><th>Strategy</th><th>Hash</th><th>Raw / Admitted</th><th>OOS</th><th>Clusters (nEff)</th><th>Gross / Net Exp</th><th>PF</th><th>Max DD</th><th>Overall 95% CI</th><th>OOS 95% CI</th><th>Status</th></tr></thead><tbody>' + rows + '</tbody></table></div>' : '<div class="empty">No trade evidence replay report loaded yet. Run scripts/run_trade_evidence_programme.py.</div>') +
        '</div>' +
        '<div class="card"><h3>Clustering Method Sensitivity</h3>' +
          (sensRows ? '<div class="table-wrap"><table><thead><tr><th>Strategy</th><th>Trades</th><th>4h Window</th><th>Market Event</th><th>Symbol Overlap</th><th>Time-Window CI</th><th>Market-Event CI</th></tr></thead><tbody>' + sensRows + '</tbody></table></div>' : '<div class="empty">No clustering report loaded yet.</div>') +
        '</div>' +
        '<div class="card"><h3>Original &amp; Open-Source Strategy Catalogue (Archive-Validated)</h3>' +
          (() => {
            const cat = (d.catalogueValidation && d.catalogueValidation.strategies) || [];
            if (!cat.length) return '<div class="empty">No strategy catalogue validation loaded yet.</div>';
            return '<div class="table-wrap"><table><thead><tr><th>Strategy</th><th>Origin</th><th>License</th><th>TF</th><th>Trades (OOS)</th><th>Net Exp (20bps)</th><th>OOS PF</th><th>Max DD</th><th>EXP-10 Overlap</th><th>Status</th></tr></thead><tbody>' +
              cat.map((c) => '<tr><td><code>' + esc(c.strategyId) + '</code></td><td>' + esc(c.originType) + '</td><td>' + esc(c.license) + '</td><td>' + esc(c.timeframe) + '</td><td>' + esc(c.acceptedTrades) + ' (' + esc(c.oosTrades) + ')</td><td>' + esc(c.netExpectancy20bpsR) + 'R</td><td>' + esc(c.oosPf20bps) + '</td><td>' + esc(c.maxDrawdownPct) + '%</td><td>' + esc(c.overlapWithExp10Pct) + '%</td><td><strong>' + esc(c.qualificationStatus) + '</strong></td></tr>').join("") +
              '</tbody></table></div>';
          })() +
        '</div>';
    }

    async function renderExperimentMonitoring() {
      el("view-title").textContent = "Experiment Monitoring & Evidence Quality";
      el("view-sub").textContent = "Read-only execution, schedule, 5-dimension evidence quality & statistical readiness";
      const [ov, dr] = await Promise.all([
        api("/monitoring/experiments/overview"),
        api("/monitoring/experiments/daily-report?limit=7")
      ]);
      const report = dr.latestReport || ov.latestDailyReport || {};
      const summary = report.portfolioSummary || {};
      const reportAssessments = Array.isArray(report.assessments) ? report.assessments : [];
      const exps = ov.experiments || [];
      const sumValues = (obj) => Object.values(obj || {}).reduce((acc, v) => acc + Number(v || 0), 0);
      const calcCompositeScore = (dims) => {
        const vals = Object.values(dims || {})
          .filter((d) => d && d.status !== "NOT_APPLICABLE" && d.status !== "UNKNOWN" && typeof d.score === "number" && Number.isFinite(d.score))
          .map((d) => d.score);
        return vals.length ? Math.round(vals.reduce((a, b) => a + b, 0) / vals.length) : "—";
      };
      const statusBadge = (s) => {
        const str = String(s || "UNKNOWN");
        const cls = /UNKNOWN/.test(str)
          ? ""
          : /NOT_APPLICABLE/.test(str)
            ? "info"
            : /HEALTHY|PASS|READY|COLLECTING/.test(str)
              ? "ok"
              : /WARN|DELAYED|INSUFFICIENT|REVIEW|DEGRADED/.test(str)
                ? "warn"
                : /FAIL|MISSED|MISMATCH/.test(str)
                  ? "danger"
                  : "info";
        return '<span class="badge ' + cls + '">' + esc(str) + '</span>';
      };

      const rows = exps.map((e) => {
        const a = e.latestAssessment || {};
        const repExp = reportAssessments.find((r) => r.experimentId === e.experimentId) || {};
        const execStatus = a.operationalStatus || a.executionStatus || repExp.executionStatus || "UNKNOWN";
        const evidStatus = a.evidenceQualityStatus || repExp.evidenceQualityStatus || "UNKNOWN";
        const dims = a.dimensions || repExp.dimensions || {};
        const score = calcCompositeScore(dims);
        const days = a.uniqueObservationDays ?? repExp.uniqueObservationDays ?? 0;
        const acc = a.acceptedSignals ?? repExp.acceptedSignals ?? 0;
        const rej = a.rejectedSignals ?? repExp.rejectedSignals ?? 0;
        const res = a.resolvedOutcomes ?? repExp.resolvedOutcomes ?? 0;
        const unres = a.unresolvedOutcomes ?? repExp.unresolvedOutcomes ?? 0;
        const sr = a.statisticalReadiness || repExp.statisticalReadiness || {};
        const ready = sr.readyForResearchReevaluation ? "READY_FOR_REEVALUATION" : "COLLECTING_SAMPLE";
        const liveQual = sr.statisticallyQualifiedForLive ? "LIVE_QUALIFIED" : "Live: NOT_QUALIFIED";
        return '<tr>' +
          '<td><code>' + esc(e.experimentId) + '</code><div class="sub">' + esc(e.observationUnit) + ' · ' + esc(e.cronExpression) + '</div></td>' +
          '<td><code>' + esc(e.observedConfigHash || e.expectedConfigHash) + '</code><div class="sub">' + esc(e.experimentState) + '</div></td>' +
          '<td>' + statusBadge(execStatus) + '</td>' +
          '<td>' + statusBadge(evidStatus) + '</td>' +
          '<td><strong>' + esc(score) + '</strong>/100</td>' +
          '<td>' + esc(days) + ' / ' + esc(e.minForwardObservationDaysForEval) + 'd</td>' +
          '<td>' + esc(acc) + ' acc / ' + esc(rej) + ' rej<div class="sub">' + esc(res) + ' res / ' + esc(unres) + ' pending</div></td>' +
          '<td>' + statusBadge(ready) + '<div class="sub">' + esc(liveQual) + '</div></td>' +
          '<td><button class="action" data-mon-exp="' + esc(e.experimentId) + '">Inspect</button></td>' +
        '</tr>';
      }).join("");

      const exp10 = exps.find((e) => e.experimentId === "EXP-10-SWING-1D-DONCHIAN-SHADOW-V1");
      const hb = exp10 && exp10.historicalBaseline;
      const totalAcc = sumValues(summary.totalAcceptedSignalsByExperiment);
      const totalRes = sumValues(summary.totalResolvedOutcomesByExperiment);
      const totalUnres = sumValues(summary.totalUnresolvedOutcomesByExperiment);

      el("content").innerHTML =
        '<div class="grid">' +
          '<div class="card"><h3>Overall Health</h3><div class="metric">' + esc(report.overallStatus || (ov.latestRun && ov.latestRun.overallStatus) || "UNKNOWN") + '</div><div class="sub">Version: ' + esc(ov.monitoringVersion) + '</div></div>' +
          '<div class="card"><h3>Experiments Healthy</h3><div class="metric">' + esc(summary.healthyCount ?? (ov.latestRun && ov.latestRun.healthyCount) ?? "—") + ' / ' + esc(exps.length) + '</div><div class="sub">Review Required: ' + esc(summary.reviewRequiredCount ?? (ov.latestRun && ov.latestRun.reviewRequiredCount) ?? 0) + '</div></div>' +
          '<div class="card"><h3>Total Forward Signals</h3><div class="metric">' + esc(totalAcc) + ' acc</div><div class="sub">' + esc(totalRes) + ' resolved · ' + esc(totalUnres) + ' unresolved</div></div>' +
          '<div class="card"><h3>Latest Monitoring Run</h3><div class="metric" style="font-size:15px;">' + esc((ov.latestRun && fmtDate(ov.latestRun.createdAt || ov.latestRun.executedAtUtc)) || "File fallback") + '</div><div class="sub">Report Date: ' + esc(report.reportDateUtc || "—") + '</div></div>' +
        '</div>' +
        '<div class="card" style="margin-bottom:16px;"><h3>Monitored Forward-Shadow Experiments</h3>' +
          '<div class="table-wrap"><table><thead><tr><th>Experiment</th><th>Config Hash / State</th><th>Execution</th><th>Evidence Quality</th><th>Score</th><th>Obs Days</th><th>Signals / Outcomes</th><th>Stat Readiness</th><th>Detail</th></tr></thead><tbody>' + rows + '</tbody></table></div>' +
        '</div>' +
        (hb ? '<div class="card" style="margin-bottom:16px;"><h3>EXP-10 Frozen Historical Baseline (Separate from Prospective Forward Evidence)</h3><div class="sub">Snapshot: <code>' + esc(hb.snapshotId) + '</code> · Raw/Capped Trades: ' + esc(hb.rawTrades) + ' / ' + esc(hb.cappedTrades) + ' · Net Exp (20bps): <strong>+' + esc(hb.netExpectancy20bpsR) + 'R</strong> · Cluster CI95: [' + esc(hb.clusterCi95[0]) + 'R, +' + esc(hb.clusterCi95[1]) + 'R] · Bonferroni p: ' + esc(hb.bonferroniPValue) + ' (threshold ' + esc(hb.bonferroniThreshold) + ') · Statistically Qualified: <strong>' + esc(hb.statisticallyQualified) + '</strong></div></div>' : '') +
        '<div class="card" id="mon-detail-card"><h3>Experiment Detail &amp; 5-Dimension Evidence Breakdown</h3><div class="empty">Select an experiment ("Inspect") above to view 5-dimension scores, alerts, and assessment timeline.</div></div>';

      document.querySelectorAll("[data-mon-exp]").forEach((btn) => {
        btn.onclick = async () => {
          const expId = btn.getAttribute("data-mon-exp");
          const detailEl = el("mon-detail-card");
          detailEl.innerHTML = '<h3>' + esc(expId) + '</h3><div class="empty">Loading detail...</div>';
          try {
            const d = await api("/monitoring/experiments/" + encodeURIComponent(expId));
            const a = d.latestAssessment || {};
            const repExp = reportAssessments.find((r) => r.experimentId === expId) || {};
            const dims = a.dimensions || repExp.dimensions || {};
            const alerts = a.degradationAlerts || repExp.degradationAlerts || a.warningCodes || repExp.warningCodes || [];
            const dimRows = Object.entries(dims).map(([k, v]) =>
              '<tr><td><code>' + esc(k) + '</code></td><td>' + statusBadge(v.status) + '</td><td><strong>' + esc(typeof v.score === "number" ? v.score + "/100" : "N/A") + '</strong></td><td>' + esc((v.reasons || []).join("; ") || "OK") + '</td></tr>'
            ).join("");
            const histRows = (d.assessmentHistory || []).slice(0, 10).map((h) =>
              '<tr><td>' + esc(fmtDate(h.assessedAt || h.assessedAtUtc)) + '</td><td>' + statusBadge(h.operationalStatus) + '</td><td>' + statusBadge(h.evidenceQualityStatus || h.evidenceStatus) + '</td><td>' + esc(calcCompositeScore(h.dimensions)) + '</td><td>' + esc(h.uniqueObservationDays) + 'd</td><td>' + esc(h.acceptedSignals) + ' acc / ' + esc(h.resolvedOutcomes) + ' res</td></tr>'
            ).join("");
            detailEl.innerHTML =
              '<h3>Detail: <code>' + esc(expId) + '</code></h3>' +
              '<div class="sub" style="margin-bottom:10px;">Next Expected: ' + esc(repExp.nextExpectedExecutionUtc || a.nextExpectedExecutionUtc || "—") + ' (Lagos: ' + esc(repExp.nextExpectedExecutionAfricaLagos || a.nextExpectedExecutionAfricaLagos || "—") + ') · Last Observation Date: ' + esc(repExp.lastValidObservationDateUtc || a.lastValidObservationDateUtc || "—") + '</div>' +
              (alerts.length ? '<div class="banner">Alerts: ' + esc(alerts.map((x) => typeof x === "string" ? x : ((x.code || "") + ": " + (x.message || ""))).join(" | ")) + '</div>' : '<div class="sub" style="color:var(--green);margin-bottom:10px;">No active monitoring alerts.</div>') +
              (dimRows ? '<div class="table-wrap" style="margin-bottom:12px;"><table><thead><tr><th>Dimension</th><th>Status</th><th>Score</th><th>Findings</th></tr></thead><tbody>' + dimRows + '</tbody></table></div>' : '') +
              (histRows ? '<h3>Recent Assessment Timeline</h3><div class="table-wrap"><table><thead><tr><th>Assessed (UTC)</th><th>Execution</th><th>Evidence</th><th>Score</th><th>Obs Days</th><th>Signals</th></tr></thead><tbody>' + histRows + '</tbody></table></div>' : '<div class="empty">No persisted assessment history yet.</div>');
          } catch (err) {
            detailEl.innerHTML = '<h3>' + esc(expId) + '</h3><div class="empty">Failed to load detail: ' + esc(err.message) + '</div>';
          }
        };
      });
    }

    async function render() {
      try {
        el("content").innerHTML = '<div class="empty">Loading...</div>';
        if (currentView === "overview") await renderOverview();
        else if (currentView === "scanner") await renderScanner();
        else if (currentView === "signals") await renderSignals({});
        else if (currentView === "strategies") await renderStrategies();
        else if (currentView === "intelligence") await renderIntelligence();
        else if (currentView === "analytics") await renderAnalytics();
        else if (currentView === "research") await renderResearch();
        else if (currentView === "experiments") await renderExperiments();
        else if (currentView === "notifications") await renderNotifications();
        else if (currentView === "settings") await renderSettings();
        else if (currentView === "track-record") await renderTrackRecord();
        else if (currentView === "nextgen-intel") await renderNextgenIntelligence();
        else if (currentView === "trade-evidence") await renderTradeEvidence();
        else if (currentView === "experiment-monitoring") await renderExperimentMonitoring();
      } catch (err) {
        if (err && err.status === 401) {
          const hadToken = typeof sessionStorage !== "undefined" && Boolean(sessionStorage.getItem("signal_dashboard_token"));
          if (hadToken) sessionStorage.removeItem("signal_dashboard_token");
          el("content").innerHTML = '<div class="card"><h3>Authentication Required</h3>' + (hadToken ? '<div class="banner" style="border-color:#7f1d1d;background:#220b0b;color:#fca5a5;">Invalid or expired dashboard access token.</div>' : '') + '<p class="sub">Enter your Dashboard Access Token (stored only in browser sessionStorage).</p><div class="filters"><input id="tok-in" type="password" placeholder="Dashboard token..." /><button class="action" id="tok-save">Unlock Dashboard</button></div></div>';
          const submitTok = () => {
            sessionStorage.setItem("signal_dashboard_token", el("tok-in").value.trim());
            render();
          };
          el("tok-save").onclick = submitTok;
          el("tok-in").onkeydown = (e) => { if (e.key === "Enter") submitTok(); };
          return;
        }
        el("content").innerHTML = '<div class="empty">Failed to load view: ' + esc(err.message) + '</div>';
      }
    }

    api("/system/health").then((h) => {
      const b = el("api-health-badge");
      b.textContent = "API: " + (h.status || "ok");
      b.className = "badge " + (h.status === "ok" ? "ok" : "warn");
    }).catch(() => {
      el("api-health-badge").textContent = "API: error";
      el("api-health-badge").className = "badge danger";
    });
    render();
  </script>
</body>
</html>`;
