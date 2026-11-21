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
    @media (max-width: 900px) { .layout { grid-template-columns: 1fr; } }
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
    main { padding: 18px 22px; overflow-x: auto; }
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
    .grid { display: grid; gap: 12px; grid-template-columns: repeat(auto-fit, minmax(210px, 1fr)); margin-bottom: 16px; }
    .card {
      background: var(--panel);
      border: 1px solid var(--border);
      border-radius: 8px;
      padding: 14px;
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
      margin-bottom: 12px;
      background: var(--panel);
      padding: 10px;
      border: 1px solid var(--border);
      border-radius: 8px;
    }
    input, select, button.action {
      background: var(--bg);
      color: var(--text);
      border: 1px solid var(--border);
      border-radius: 5px;
      padding: 6px 9px;
      font-size: 12px;
    }
    button.action { cursor: pointer; background: var(--panel-2); }
    button.action:hover { border-color: var(--accent); color: var(--accent); }
    table { width: 100%; border-collapse: collapse; font-size: 12px; }
    th, td { text-align: left; padding: 8px 10px; border-bottom: 1px solid var(--border); }
    th { color: var(--muted); font-weight: 600; font-size: 11px; text-transform: uppercase; background: var(--panel); }
    tr.clickable:hover { background: var(--panel-2); cursor: pointer; }
    code { font-family: var(--mono); font-size: 11px; color: var(--accent); }
    .empty { color: var(--muted); padding: 18px; text-align: center; border: 1px dashed var(--border); border-radius: 6px; }
    pre { background: var(--bg); border: 1px solid var(--border); padding: 10px; border-radius: 6px; overflow: auto; font-family: var(--mono); font-size: 11px; }
    .split { display: grid; gap: 14px; grid-template-columns: repeat(auto-fit, minmax(340px, 1fr)); }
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
      const r = await fetch("/api/v1" + path);
      if (!r.ok) throw new Error("HTTP " + r.status);
      return r.json();
    };

    let currentView = "overview";
    const el = (id) => document.getElementById(id);

    document.querySelectorAll(".nav-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        currentView = btn.dataset.view;
        document.querySelectorAll(".nav-btn").forEach((b) => b.classList.toggle("active", b === btn));
        render();
      });
    });

    async function renderOverview() {
      el("view-title").textContent = "Overview";
      el("view-sub").textContent = "Separated shadow evaluations, prospective experiments, and historical backtests";
      const d = await api("/dashboard/overview");
      const s = d.shadowOverview;
      const e8 = d.prospectiveExperiments.exp08;
      const e9 = d.prospectiveExperiments.exp09;
      el("content").innerHTML = \`
        <div class="banner">Dataset Separation Enforced: Historical backtests, EXP-08, EXP-09, and shadow evaluations are never combined into a single performance figure. Actual user account exposure is unknown.</div>
        <div class="grid">
          <div class="card"><h3>Shadow Signals</h3><div class="metric">\${esc(s.totalGenerated)}</div><div class="sub">Active: \${s.active} | Pending: \${s.pending} | Resolved: \${s.resolved}</div></div>
          <div class="card"><h3>Cancelled / Expired</h3><div class="metric">\${esc(s.cancelled)} / \${esc(s.expired)}</div><div class="sub">Rejected Setups: \${esc(s.rejectedSetups)}</div></div>
          <div class="card"><h3>EXP-09 (HTF-A2-BFG)</h3><div class="metric">\${esc(e9.state)}</div><div class="sub">Hash: <code>\${esc(e9.configurationHash || "—")}</code> | Signals: \${e9.totalSignals} (Pending: \${e9.pendingOutcomes})</div></div>
          <div class="card"><h3>EXP-08 (Volatility 1h)</h3><div class="metric">\${esc(e8.state)}</div><div class="sub">Hash: <code>\${esc(e8.configurationHash || "—")}</code> | Signals: \${e8.totalSignals} (Pending: \${e8.pendingOutcomes})</div></div>
          <div class="card"><h3>Historical Backtests</h3><div class="metric">\${esc(d.historicalBacktests.totalRuns)}</div><div class="sub">Completed: \${d.historicalBacktests.completedRuns} | Research-Only</div></div>
          <div class="card"><h3>Open System Alerts</h3><div class="metric">\${esc(d.openAlertsCount)}</div><div class="sub">Latest Shadow Eval: \${fmtDate(s.latestSignalAt)}</div></div>
        </div>
        <div class="split">
          <div class="card">
            <h3>Latest Market Regimes</h3>
            \${d.marketRegimes.length === 0 ? '<div class="empty">No regime observations recorded yet.</div>' : '<table><thead><tr><th>Symbol</th><th>TF</th><th>Regime</th><th>Observed</th></tr></thead><tbody>' + d.marketRegimes.map(r => '<tr><td><strong>'+esc(r.symbol)+'</strong></td><td>'+esc(r.timeframe)+'</td><td><code>'+esc(r.regime)+'</code></td><td>'+fmtDate(r.observedAt)+'</td></tr>').join('') + '</tbody></table>'}
          </div>
          <div class="card">
            <h3>Data Freshness (Latest Candles)</h3>
            \${d.dataFreshness.length === 0 ? '<div class="empty">No candle freshness rows available.</div>' : '<table><thead><tr><th>Symbol</th><th>TF</th><th>Latest Close</th></tr></thead><tbody>' + d.dataFreshness.slice(0, 12).map(c => '<tr><td>'+esc(c.symbol)+'</td><td>'+esc(c.timeframe)+'</td><td>'+fmtDate(c.latestCloseTime || c.latest_close_time)+'</td></tr>').join('') + '</tbody></table>'}
          </div>
        </div>
      \`;
    }

    async function renderSignals(filters = {}) {
      el("view-title").textContent = "Signal Explorer";
      el("view-sub").textContent = "Searchable hypothetical signals (click any row for full deterministic reasoning)";
      const qs = new URLSearchParams();
      Object.entries(filters).forEach(([k, v]) => { if (v) qs.set(k, v); });
      const res = await api("/dashboard/signals?" + qs.toString());
      el("content").innerHTML = \`
        <div class="filters">
          <input id="f-search" placeholder="Search symbol/key/regime..." value="\${esc(filters.search || "")}" />
          <select id="f-dir"><option value="">All Directions</option><option value="LONG" \${filters.direction==="LONG"?"selected":""}>LONG</option><option value="SHORT" \${filters.direction==="SHORT"?"selected":""}>SHORT</option></select>
          <select id="f-tf"><option value="">All TF</option><option value="15m">15m</option><option value="1h">1h</option><option value="4h">4h</option><option value="1d">1d</option></select>
          <select id="f-ds"><option value="">All Datasets</option><option value="SHADOW_EVALUATION" \${filters.datasetType==="SHADOW_EVALUATION"?"selected":""}>SHADOW_EVALUATION</option><option value="PROSPECTIVE_SHADOW" \${filters.datasetType==="PROSPECTIVE_SHADOW"?"selected":""}>PROSPECTIVE_SHADOW</option></select>
          <button class="action" id="f-apply">Filter</button>
        </div>
        <div class="card">
          <h3>Signals (\${esc(res.total)})</h3>
          \${res.data.length === 0 ? '<div class="empty">No signals match the current filters.</div>' : \`
            <table>
              <thead><tr><th>Signal Key</th><th>Dataset</th><th>Instrument</th><th>Strategy</th><th>Dir</th><th>TF</th><th>Entry</th><th>Stop</th><th>TP1</th><th>R:R</th><th>Lifecycle</th><th>Outcome</th><th>Created</th></tr></thead>
              <tbody>
                \${res.data.map(s => \`<tr class="clickable" data-key="\${esc(s.id)}">
                  <td><code>\${esc(String(s.signalKey).slice(0, 22))}</code></td>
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
            </table>
          \`}
        </div>
      \`;
      el("f-apply").onclick = () => renderSignals({
        search: el("f-search").value,
        direction: el("f-dir").value,
        timeframe: el("f-tf").value,
        datasetType: el("f-ds").value
      });
      document.querySelectorAll("tr.clickable").forEach((tr) => {
        tr.onclick = () => renderSignalDetail(tr.dataset.key);
      });
    }

    async function renderSignalDetail(key) {
      el("view-title").textContent = "Signal Detail";
      el("view-sub").textContent = "Grounded deterministic evidence & lifecycle history";
      const d = await api("/dashboard/signals/" + encodeURIComponent(key));
      el("content").innerHTML = \`
        <button class="action" id="back-signals" style="margin-bottom:12px;">← Back to Signals</button>
        <div class="split">
          <div class="card">
            <h3>Signal Record (\${esc(d.datasetType)})</h3>
            <pre>\${esc(JSON.stringify(d.signal, null, 2))}</pre>
          </div>
          <div class="card">
            <h3>Intelligence Snapshot &amp; Transitions</h3>
            <pre>\${esc(JSON.stringify({ transitions: d.transitions, snapshot: d.snapshot }, null, 2))}</pre>
          </div>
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
          <table>
            <thead><tr><th>Strategy ID</th><th>Category</th><th>Timeframes</th><th>Dir</th><th>Enabled</th><th>Approved</th><th>Historical Status</th><th>Prospective</th><th>Maturity</th></tr></thead>
            <tbody>
              \${res.data.map(s => \`<tr class="clickable" data-sid="\${esc(s.id)}">
                <td><code>\${esc(s.id)}</code></td>
                <td>\${esc(s.category)}</td>
                <td>\${esc((s.supportedTimeframes || []).join(", "))}</td>
                <td>\${esc(s.direction)}</td>
                <td>\${s.enabled ? "YES" : "NO"}</td>
                <td>\${s.approved ? "YES" : "NO"}</td>
                <td>\${esc(s.historicalValidationStatus)}</td>
                <td>\${esc(s.prospectiveValidationStatus)}</td>
                <td>\${esc(s.researchMaturity)}</td>
              </tr>\`).join("")}
            </tbody>
          </table>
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
      el("view-sub").textContent = "Structure, liquidity, regime v2, cross-market, PDF knowledge & news";
      const [snaps, regimes, xmk, kRules, kConflicts, news] = await Promise.all([
        api("/intelligence/snapshots?limit=10").catch(() => ({ data: [] })),
        api("/intelligence/regimes?limit=15").catch(() => ({ data: [] })),
        api("/intelligence/cross-market?limit=15").catch(() => ({ data: [] })),
        api("/knowledge/rules").catch(() => ({ data: [] })),
        api("/knowledge/conflicts").catch(() => ({ data: [] })),
        api("/news?limit=10").catch(() => ({ data: [] }))
      ]);
      el("content").innerHTML = \`
        <div class="split">
          <div class="card"><h3>Regime Observations</h3><pre>\${esc(JSON.stringify(regimes.data || regimes, null, 2))}</pre></div>
          <div class="card"><h3>Cross-Market Relationships</h3><pre>\${esc(JSON.stringify(xmk.data || xmk, null, 2))}</pre></div>
          <div class="card"><h3>PDF Knowledge Rules &amp; Conflicts</h3><pre>\${esc(JSON.stringify({ rules: kRules.data || kRules, conflicts: kConflicts.data || kConflicts }, null, 2))}</pre></div>
          <div class="card"><h3>Validated News &amp; Snapshots</h3><pre>\${esc(JSON.stringify({ news: news.data || news, snapshots: (snaps.data || snaps).slice(0, 3) }, null, 2))}</pre></div>
        </div>
      \`;
    }

    async function renderAnalytics() {
      el("view-title").textContent = "Performance & Risk Analytics";
      el("view-sub").textContent = "Authoritative outcome-v3 & cluster-risk analytics (historical vs prospective separated)";
      const [perf, risk] = await Promise.all([api("/analytics/performance"), api("/analytics/risk")]);
      el("content").innerHTML = \`
        <div class="banner">\${esc(perf.separationPolicy)} Actual user account exposure is unknown.</div>
        <div class="split">
          <div class="card"><h3>Prospective Shadow Performance (EXP-08 vs EXP-09)</h3><pre>\${esc(JSON.stringify(perf.prospectiveExperiments, null, 2))}</pre></div>
          <div class="card"><h3>Shadow Evaluations &amp; Historical Backtests</h3><pre>\${esc(JSON.stringify({ shadowEvaluations: perf.shadowEvaluations, historicalBacktestsCount: perf.historicalBacktests.totalRuns }, null, 2))}</pre></div>
          <div class="card"><h3>Hypothetical Portfolio Risk &amp; Concentration</h3><pre>\${esc(JSON.stringify(risk, null, 2))}</pre></div>
        </div>
      \`;
    }

    async function renderResearch() {
      el("view-title").textContent = "Research Lab";
      el("view-sub").textContent = "Hypotheses, promotion decisions, and qualification gates";
      const [hyps, promos] = await Promise.all([
        api("/research/hypotheses").catch(() => ({ data: [] })),
        api("/research/promotion/decisions").catch(() => ({ data: [] }))
      ]);
      el("content").innerHTML = \`
        <div class="split">
          <div class="card"><h3>Promotion Decisions</h3><pre>\${esc(JSON.stringify(promos.data || promos, null, 2))}</pre></div>
          <div class="card"><h3>Registered Hypotheses</h3><pre>\${esc(JSON.stringify(hyps.data || hyps, null, 2))}</pre></div>
        </div>
      \`;
    }

    async function renderExperiments() {
      el("view-title").textContent = "Experiments Center";
      el("view-sub").textContent = "Isolated forward-shadow experiments (EXP-08 & EXP-09 strictly separated)";
      const [exps, e9Status, e9Perf, e8Status] = await Promise.all([
        api("/research/forward-shadow/experiments").catch(() => ({ data: [] })),
        api("/research/forward-shadow/experiments/EXP-09-HTF-A2-BFG-SHADOW-V1/status").catch(() => null),
        api("/research/forward-shadow/experiments/EXP-09-HTF-A2-BFG-SHADOW-V1/performance").catch(() => null),
        api("/research/forward-shadow/experiments/EXP-08-FORWARD-SHADOW-V1/status").catch(() => null)
      ]);
      el("content").innerHTML = \`
        <div class="banner">PROSPECTIVE SHADOW MONITORING: EXP-09-HTF-A2-BFG-SHADOW-V1 is collecting prospective observations and is NOT statistically qualified yet. EXP-08 and EXP-09 are never combined.</div>
        <div class="split">
          <div class="card"><h3>EXP-09-HTF-A2-BFG-SHADOW-V1 (4h/1d Short)</h3><pre>\${esc(JSON.stringify({ status: e9Status, performance: e9Perf }, null, 2))}</pre></div>
          <div class="card"><h3>EXP-08-FORWARD-SHADOW-V1 (1h Volatility Long)</h3><pre>\${esc(JSON.stringify(e8Status, null, 2))}</pre></div>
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
          \${res.data.length === 0 ? '<div class="empty">No notifications or alerts recorded.</div>' : '<table><thead><tr><th>Timestamp</th><th>Source</th><th>Category</th><th>Severity</th><th>Message</th><th>Status</th></tr></thead><tbody>' + res.data.map(n => '<tr><td>'+fmtDate(n.timestamp)+'</td><td><code>'+esc(n.source)+'</code></td><td>'+esc(n.category)+'</td><td>'+esc(n.severity)+'</td><td>'+esc(n.message)+'</td><td>'+(n.resolved?'RESOLVED':'OPEN')+'</td></tr>').join('') + '</tbody></table>'}
        </div>
      \`;
    }

    async function renderSettings() {
      el("view-title").textContent = "Platform Safety & Settings";
      el("view-sub").textContent = "Read-only safety invariants & system health";
      const health = await api("/system/health");
      el("content").innerHTML = \`<div class="card"><h3>System Health &amp; Safety Posture</h3><pre>\${esc(JSON.stringify(health, null, 2))}</pre></div>\`;
    }

    async function render() {
      try {
        el("content").innerHTML = '<div class="empty">Loading...</div>';
        if (currentView === "overview") await renderOverview();
        else if (currentView === "signals") await renderSignals({});
        else if (currentView === "strategies") await renderStrategies();
        else if (currentView === "intelligence") await renderIntelligence();
        else if (currentView === "analytics") await renderAnalytics();
        else if (currentView === "research") await renderResearch();
        else if (currentView === "experiments") await renderExperiments();
        else if (currentView === "notifications") await renderNotifications();
        else if (currentView === "settings") await renderSettings();
      } catch (err) {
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
