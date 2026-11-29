import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { chromium } from "playwright";

const BASE_URL = (process.env.DASHBOARD_BASE_URL || "http://127.0.0.1:14402").replace(/\/+$/, "");
const DASHBOARD_URL = `${BASE_URL}/api/v1/dashboard`;
const TOKEN = process.env.DASHBOARD_ACCESS_TOKEN || "";
const SCREENSHOT_DIR = process.env.SCREENSHOT_DIR || "/tmp/signal-engine-browser-screenshots";
const SECRET_PATTERNS = [
  process.env.DEEPSEEK_API_KEY,
  process.env.ADMIN_API_KEY,
  process.env.POSTGRES_PASSWORD,
  process.env.TWELVE_DATA_API_KEY,
  process.env.TELEGRAM_BOT_TOKEN
].filter((v) => v && v.length >= 6);

fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });

const results = {
  browserVersion: "",
  os: process.platform,
  baseUrl: BASE_URL,
  auth: {},
  views: {},
  viewports: {},
  consoleErrors: [],
  pageErrors: [],
  failedRequests: []
};

function assertNoSecrets(text, label) {
  for (const secret of SECRET_PATTERNS) {
    assert.equal(text.includes(secret), false, `Secret leaked in ${label}`);
  }
}

async function main() {
  const browser = await chromium.launch({ headless: true });
  results.browserVersion = browser.version();

  try {
    // 1. Authentication & Security checks
    const authCtx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const authPage = await authCtx.newPage();

    const htmlResp = await authPage.request.get(DASHBOARD_URL);
    assert.equal(htmlResp.status(), 200, "Dashboard HTML shell should load");
    const htmlBody = await htmlResp.text();
    assertNoSecrets(htmlBody, "dashboard HTML");
    if (TOKEN) {
      assert.equal(htmlBody.includes(TOKEN), false, "Dashboard token must not be embedded in HTML");
    }

    const unauthOverview = await authPage.request.get(`${BASE_URL}/api/v1/dashboard/overview`);
    if (TOKEN) {
      assert.equal(unauthOverview.status(), 401, "Unauthenticated overview must return 401");
      const wrongOverview = await authPage.request.get(`${BASE_URL}/api/v1/dashboard/overview`, {
        headers: { "x-dashboard-token": "wrong-token-value-12345" }
      });
      assert.equal(wrongOverview.status(), 401, "Wrong token must return 401");

      await authPage.goto(DASHBOARD_URL, { waitUntil: "domcontentloaded" });
      await authPage.waitForSelector("#tok-in", { timeout: 15000 });
      await authPage.fill("#tok-in", "wrong-token-value-12345");
      await authPage.click("#tok-save");
      await authPage.waitForSelector(".banner", { timeout: 15000 });
      const errBanner = await authPage.textContent(".banner");
      assert.match(errBanner || "", /Invalid or expired dashboard access token/i);

      await authPage.fill("#tok-in", TOKEN);
      await authPage.click("#tok-save");
      await authPage.waitForSelector(".grid .card", { timeout: 15000 });
      results.auth = { unauthenticatedStatus: 401, wrongTokenStatus: 401, validTokenUnlocked: true, tokenInHtml: false };
    } else {
      await authPage.goto(DASHBOARD_URL, { waitUntil: "domcontentloaded" });
      await authPage.waitForSelector(".grid .card", { timeout: 15000 });
      results.auth = { unauthenticatedStatus: 200, authDisabledInEnv: true, tokenInHtml: false };
    }
    await authCtx.close();

    // 2. Authenticated 9-view functional acceptance
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await ctx.newPage();

    page.on("console", (msg) => {
      if (msg.type() === "error") results.consoleErrors.push(msg.text());
    });
    page.on("pageerror", (err) => {
      results.pageErrors.push(err.message);
    });
    page.on("response", (res) => {
      if (res.status() >= 500) {
        results.failedRequests.push({ url: res.url(), status: res.status() });
      }
    });

    await page.addInitScript((tok) => {
      if (tok) sessionStorage.setItem("signal_dashboard_token", tok);
    }, TOKEN);

    await page.goto(DASHBOARD_URL, { waitUntil: "domcontentloaded" });
    await page.waitForSelector(".grid .card", { timeout: 15000 });

    // View 1: Overview
    const overviewText = await page.textContent("body");
    assertNoSecrets(overviewText || "", "overview");
    assert.match(overviewText || "", /tradingExecution=false/);
    assert.match(overviewText || "", /autoApproveAllowed=false/);
    assert.match(overviewText || "", /TONUSDT=DISABLED/);
    assert.match(overviewText || "", /EXP-09/);
    assert.match(overviewText || "", /EXP-08/);
    assert.match(overviewText || "", /Host Resources/i);
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, "01-overview-1440x900.png"), fullPage: true });
    results.views.overview = { passed: true };

    // View 2: Signals (filters, sorting, pagination, detail)
    await page.click('.nav-btn[data-view="signals"]');
    await page.waitForSelector("#f-apply");
    const sigText = await page.textContent("#content");
    assert.match(sigText || "", /Signals \(/);
    await page.selectOption("#f-dir", "LONG");
    await page.selectOption("#f-sort", "rr_desc");
    await page.click("#f-apply");
    await page.waitForSelector("#f-apply");
    const hasRows = (await page.locator("tr.clickable[data-key]").count()) > 0;
    if (hasRows) {
      await page.locator("tr.clickable[data-key]").first().click();
      await page.waitForSelector("#back-signals");
      const detailText = await page.textContent("#content");
      assert.match(detailText || "", /15-Dimension Deterministic Reasoning Matrix/i);
      await page.click("#back-signals");
      await page.waitForSelector("#f-apply");
    }
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, "02-signals-1440x900.png"), fullPage: true });
    results.views.signals = { passed: true, inspectedDetail: hasRows };

    // View 3: Strategies
    await page.click('.nav-btn[data-view="strategies"]');
    await page.waitForSelector("tr[data-sid]");
    const stratText = await page.textContent("#content");
    assert.match(stratText || "", /autoApproveAllowed=false/);
    await page.locator("tr[data-sid]").first().click();
    await page.waitForSelector("#back-strats");
    await page.click("#back-strats");
    await page.waitForSelector("tr[data-sid]");
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, "03-strategies-1440x900.png"), fullPage: true });
    results.views.strategies = { passed: true };

    // View 4: Market Intelligence (all 8 required symbols)
    await page.click('.nav-btn[data-view="intelligence"]');
    await page.waitForSelector("#intel-sym");
    const intelSymbols = ["BTCUSDT", "ETHUSDT", "SOLUSDT", "XRPUSDT", "EUR_USD", "GBP_USD", "USD_JPY", "XAU_USD"];
    const intelResults = {};
    for (const sym of intelSymbols) {
      if (sym !== "BTCUSDT") {
        await Promise.all([
          page.waitForResponse((r) => r.url().includes(`/dashboard/market-intelligence?symbol=${encodeURIComponent(sym)}`) && r.status() === 200),
          page.selectOption("#intel-sym", sym)
        ]);
      }
      await page.waitForFunction((s) => {
        const el = document.querySelector("#intel-custom");
        return el && el.value === s;
      }, sym);
      const body = (await page.textContent("#content")) || "";
      assertNoSecrets(body, `intelligence:${sym}`);
      intelResults[sym] = body.includes("Insufficient closed candles") ? "UNAVAILABLE_HONEST" : "ANALYZED";
    }
    await Promise.all([
      page.waitForResponse((r) => r.url().includes("/dashboard/market-intelligence?symbol=BTCUSDT") && r.status() === 200),
      page.selectOption("#intel-sym", "BTCUSDT")
    ]);
    await page.waitForFunction(() => document.querySelector("#intel-custom")?.value === "BTCUSDT");
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, "04-intelligence-1440x900.png"), fullPage: true });
    results.views.intelligence = { passed: true, symbols: intelResults };

    // View 5: Analytics (compare with API)
    await page.click('.nav-btn[data-view="analytics"]');
    await page.waitForFunction(() => (document.querySelector("#content")?.textContent || "").includes("Cumulative Resolved Net R"));
    const analyticsApi = await page.evaluate(async () => {
      const tok = sessionStorage.getItem("signal_dashboard_token");
      const r = await fetch("/api/v1/analytics/performance", { headers: tok ? { "x-dashboard-token": tok } : {} });
      return r.json();
    });
    const analyticsText = (await page.textContent("#content")) || "";
    assert.match(analyticsText, /Cumulative Resolved Net R/i);
    assert.ok(analyticsText.includes(String(analyticsApi.shadowEvaluations.resolvedTrades)), "Resolved trades count matches API");
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, "05-analytics-1440x900.png"), fullPage: true });
    results.views.analytics = { passed: true, resolvedTrades: analyticsApi.shadowEvaluations.resolvedTrades };

    // View 6: Research Lab
    await page.click('.nav-btn[data-view="research"]');
    await page.waitForFunction(() => (document.querySelector("#content")?.textContent || "").includes("Historical Backtest Runs"));
    const researchText = (await page.textContent("#content")) || "";
    assert.match(researchText, /Historical Backtest Runs/i);
    assert.match(researchText, /Walk-Forward/i);
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, "06-research-1440x900.png"), fullPage: true });
    results.views.research = { passed: true };

    // View 7: Experiments
    await page.click('.nav-btn[data-view="experiments"]');
    await page.waitForFunction(() => (document.querySelector("#content")?.textContent || "").includes("EXP-09-HTF-A2-BFG-SHADOW-V1"));
    const expText = (await page.textContent("#content")) || "";
    assert.match(expText, /EXP-09-HTF-A2-BFG-SHADOW-V1/);
    assert.match(expText, /EXP-08-FORWARD-SHADOW-V1/);
    assert.match(expText, /f97254aabcaeb0b8/);
    const hasSeededExps = !expText.includes("All Forward Experiments[]");
    if (hasSeededExps) {
      assert.match(expText, /b62f70677f206c08/);
    }
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, "07-experiments-1440x900.png"), fullPage: true });
    results.views.experiments = { passed: true, seededExperimentsPresent: hasSeededExps };

    // View 8: Notifications
    await page.click('.nav-btn[data-view="notifications"]');
    await page.waitForFunction(() => (document.querySelector("#content")?.textContent || "").includes("In-App Notifications Only"));
    const notifText = (await page.textContent("#content")) || "";
    assert.match(notifText, /In-App Notifications Only/i);
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, "08-notifications-1440x900.png"), fullPage: true });
    results.views.notifications = { passed: true };

    // View 9: Settings
    await page.click('.nav-btn[data-view="settings"]');
    await page.waitForFunction(() => (document.querySelector("#content")?.textContent || "").includes("tradingExecution"));
    const settingsText = (await page.textContent("#content")) || "";
    assert.match(settingsText, /"tradingExecution": false/);
    assert.match(settingsText, /"autoApproveAllowed": false/);
    assert.match(settingsText, /"tonusdtDisabled": true/);
    assertNoSecrets(settingsText, "settings");
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, "09-settings-1440x900.png"), fullPage: true });
    results.views.settings = { passed: true };

    // View 10: Market Scanner
    await page.click('.nav-btn[data-view="scanner"]');
    await page.waitForFunction(() => {
      const txt = document.querySelector("#content")?.textContent || "";
      return txt.includes("Instrument Coverage") && txt.includes("Total Instruments");
    });
    const scannerText = (await page.textContent("#content")) || "";
    assert.match(scannerText, /Binance USD-M/);
    assertNoSecrets(scannerText, "scanner");
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, "10-scanner-1440x900.png"), fullPage: true });
    results.views.scanner = { passed: true };

    // View 11: Track Record
    await page.click('.nav-btn[data-view="track-record"]');
    await page.waitForFunction(() => {
      const txt = document.querySelector("#content")?.textContent || "";
      return txt.includes("Live Hypothetical Track Record") && txt.includes("SHADOW Tier");
    });
    const trText = (await page.textContent("#content")) || "";
    assert.match(trText, /EXPERIMENTAL Tier/);
    assert.match(trText, /QUALIFIED Tier/);
    assertNoSecrets(trText, "track-record");
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, "11-track-record-1440x900.png"), fullPage: true });
    results.views.trackRecord = { passed: true };

    // 3. Viewport testing (4 viewports)
    const viewports = [
      { name: "desktop-1440x900", width: 1440, height: 900 },
      { name: "laptop-1366x768", width: 1366, height: 768 },
      { name: "tablet-768x1024", width: 768, height: 1024 },
      { name: "mobile-390x844", width: 390, height: 844 }
    ];
    for (const vp of viewports) {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      await page.click('.nav-btn[data-view="overview"]');
      await page.waitForSelector(".grid .card");
      const overflowOverview = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
      await page.click('.nav-btn[data-view="signals"]');
      await page.waitForSelector("#f-apply");
      const overflowSignals = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
      await page.click('.nav-btn[data-view="scanner"]');
      await page.waitForSelector(".card");
      const overflowScanner = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
      await page.screenshot({ path: path.join(SCREENSHOT_DIR, `viewport-${vp.name}-signals.png`), fullPage: false });
      results.viewports[vp.name] = {
        width: vp.width,
        height: vp.height,
        horizontalOverflowOverview: overflowOverview,
        horizontalOverflowSignals: overflowSignals,
        horizontalOverflowScanner: overflowScanner
      };
      assert.equal(overflowOverview, false, `Horizontal overflow on overview at ${vp.name}`);
      assert.equal(overflowSignals, false, `Horizontal overflow on signals at ${vp.name}`);
      assert.equal(overflowScanner, false, `Horizontal overflow on scanner at ${vp.name}`);
    }

    const unexpectedConsoleErrors = results.consoleErrors.filter((e) => !e.includes("status of 404"));
    assert.equal(unexpectedConsoleErrors.length, 0, `Unexpected console errors: ${unexpectedConsoleErrors.join("; ")}`);
    assert.equal(results.pageErrors.length, 0, `Page errors: ${results.pageErrors.join("; ")}`);
    assert.equal(results.failedRequests.length, 0, `5xx responses: ${JSON.stringify(results.failedRequests)}`);

    console.log(JSON.stringify(results, null, 2));
  } finally {
    await browser.close();
  }
}

main().catch((err) => {
  console.error("BROWSER ACCEPTANCE FAILED:", err);
  console.error(JSON.stringify(results, null, 2));
  process.exit(1);
});
