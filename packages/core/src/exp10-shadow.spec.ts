import { describe, expect, it } from "vitest";
import {
  EXP10_FORWARD_EXPERIMENT_ID,
  EXP10_FROZEN_CONFIG_HASH,
  EXP10_PROSPECTIVE_EXECUTION_MODEL,
  allocateExp10SignalsWithPortfolioCaps,
  assertExp10ConfigHash,
  canTransitionExp10State,
  computeResumeMetadata,
  evaluateExp10OnDailyClose,
  resolveExp10OutcomeDualCost
} from "./exp10-shadow.js";
import { summarizeExp10ProspectiveAnalytics } from "./exp10-analytics.js";
import type { DonchianBarInput } from "./donchian-swing.js";

const DAY_MS = 86_400_000;
const BASE_MS = 1_700_000_000_000 - (1_700_000_000_000 % DAY_MS);

function makeTrend1dBars(n: number, start = 100, step = 2.0): DonchianBarInput[] {
  const out: DonchianBarInput[] = [];
  for (let i = 0; i < n; i++) {
    const close = start + i * step;
    const open = close - 0.5;
    out.push({
      openTime: BASE_MS + i * DAY_MS,
      closeTime: BASE_MS + (i + 1) * DAY_MS - 1,
      open,
      high: close + 0.4,
      low: open - 0.4,
      close,
      volume: 1000 + i * 5,
      complete: true
    });
  }
  return out;
}

describe("EXP-10 Prospective Shadow Engine & Analytics", () => {
  it("enforces lifecycle transition guards and preserves downtime on resume", () => {
    expect(canTransitionExp10State("REGISTERED", "RUNNING", { ownerApproved: false }).allowed).toBe(false);
    expect(canTransitionExp10State("REGISTERED", "RUNNING", { ownerApproved: true }).allowed).toBe(true);
    expect(canTransitionExp10State("COMPLETED", "RUNNING", { ownerApproved: true }).allowed).toBe(false);
    expect(canTransitionExp10State("PAUSED", "RUNNING").allowed).toBe(true);

    const resumed = computeResumeMetadata({
      startedAtMs: 1000,
      pausedAtMs: 5000,
      resumedAtMs: 9000,
      priorDowntimeWindows: [{ pausedAtMs: 2000, resumedAtMs: 3000, durationMs: 1000 }]
    });
    expect(resumed.startedAtMs).toBe(1000);
    expect(resumed.pausedAtMs).toBeNull();
    expect(resumed.downtimeWindows).toHaveLength(2);
    expect(resumed.downtimeWindows[1]!.durationMs).toBe(4000);
  });

  it("enforces frozen configuration hash", () => {
    expect(() => assertExp10ConfigHash(EXP10_FROZEN_CONFIG_HASH)).not.toThrow();
    expect(() => assertExp10ConfigHash("deadbeef12345678")).toThrow(/hash mismatch/i);
  });

  it("uses livePriceAtEval at evalTimeMs (no retrospective 00:00 UTC fill) and deterministic signalKey", () => {
    const bars = makeTrend1dBars(110);
    const lastBar = bars[bars.length - 1]!;
    const evalTimeMs = lastBar.openTime + DAY_MS + 8 * 60_000; // 00:08 UTC next day
    const res = evaluateExp10OnDailyClose({
      symbol: "BTCUSDT",
      candles1d: bars,
      livePriceAtEval: lastBar.close + 0.75,
      livePriceTimestampMs: evalTimeMs - 1000,
      referenceNextBarOpen: lastBar.close + 0.1,
      configurationHash: EXP10_FROZEN_CONFIG_HASH,
      experimentStartedAtMs: lastBar.openTime,
      evalTimeMs
    });

    expect(res.dataQualityState).toBe("HEALTHY");
    expect(res.signal).not.toBeNull();
    expect(res.signal!.prospectiveExecutionModel).toBe(EXP10_PROSPECTIVE_EXECUTION_MODEL);
    expect(res.signal!.entryTime).toBe(evalTimeMs);
    expect(res.signal!.livePriceTimestampMs).toBe(evalTimeMs - 1000);
    expect(res.signal!.livePriceSource).toBe("binance_usdm_ticker_price");
    expect(res.signal!.entryPrice).toBeCloseTo(lastBar.close + 0.75, 8);
    expect(res.signal!.referenceNextBarOpen).toBeCloseTo(lastBar.close + 0.1, 8);
    expect(res.signal!.signalKey.startsWith("fwd_")).toBe(true);
    expect(EXP10_FORWARD_EXPERIMENT_ID).toBe("EXP-10-SWING-1D-DONCHIAN-SHADOW-V1");
  });

  it("rejects stale live prices (>15m), future-dated prices, and already-breached stops", () => {
    const bars = makeTrend1dBars(110);
    const lastBar = bars[bars.length - 1]!;
    const evalTimeMs = lastBar.openTime + DAY_MS + 8 * 60_000;

    const staleLive = evaluateExp10OnDailyClose({
      symbol: "BTCUSDT",
      candles1d: bars,
      livePriceAtEval: lastBar.close,
      livePriceTimestampMs: evalTimeMs - 20 * 60_000,
      configurationHash: EXP10_FROZEN_CONFIG_HASH,
      experimentStartedAtMs: lastBar.openTime,
      evalTimeMs
    });
    expect(staleLive.dataQualityState).toBe("STALE");
    expect(staleLive.skipReason).toBe("STALE_LIVE_PRICE");

    const futureLive = evaluateExp10OnDailyClose({
      symbol: "BTCUSDT",
      candles1d: bars,
      livePriceAtEval: lastBar.close,
      livePriceTimestampMs: evalTimeMs + 5000,
      configurationHash: EXP10_FROZEN_CONFIG_HASH,
      experimentStartedAtMs: lastBar.openTime,
      evalTimeMs
    });
    expect(futureLive.dataQualityState).toBe("INVALID");
    expect(futureLive.skipReason).toBe("FUTURE_LIVE_PRICE");

    const breached = evaluateExp10OnDailyClose({
      symbol: "BTCUSDT",
      candles1d: bars,
      livePriceAtEval: lastBar.close - 50.0, // below structural stop
      livePriceTimestampMs: evalTimeMs - 1000,
      configurationHash: EXP10_FROZEN_CONFIG_HASH,
      experimentStartedAtMs: lastBar.openTime,
      evalTimeMs
    });
    expect(breached.signal).toBeNull();
    expect(breached.skipReason).toBe("STOP_ALREADY_BREACHED_AT_EVAL");
  });

  it("rejects stale candles (>36h) and pre-start candles", () => {
    const bars = makeTrend1dBars(110);
    const lastBar = bars[bars.length - 1]!;
    const staleEvalMs = lastBar.closeTime! + 40 * 3_600_000;
    const staleRes = evaluateExp10OnDailyClose({
      symbol: "BTCUSDT",
      candles1d: bars,
      livePriceAtEval: lastBar.close,
      livePriceTimestampMs: staleEvalMs - 1000,
      configurationHash: EXP10_FROZEN_CONFIG_HASH,
      experimentStartedAtMs: lastBar.openTime,
      evalTimeMs: staleEvalMs
    });
    expect(staleRes.dataQualityState).toBe("STALE");
    expect(staleRes.signal).toBeNull();

    const preStartEvalMs = lastBar.closeTime! + 8 * 60_000;
    const preStartRes = evaluateExp10OnDailyClose({
      symbol: "BTCUSDT",
      candles1d: bars,
      livePriceAtEval: lastBar.close,
      livePriceTimestampMs: preStartEvalMs - 1000,
      configurationHash: EXP10_FROZEN_CONFIG_HASH,
      experimentStartedAtMs: lastBar.openTime + DAY_MS,
      evalTimeMs: preStartEvalMs
    });
    expect(preStartRes.signal).toBeNull();
    expect(preStartRes.skipReason).toBe("NO_PROSPECTIVE_CANDLE_AFTER_START");
  });

  it("applies cross-day portfolio caps (onePerSymbol, maxOpen=5, maxSameDir=2)", () => {
    const bars = makeTrend1dBars(110);
    const lastBar = bars[bars.length - 1]!;
    const evalTimeMs = lastBar.openTime + DAY_MS + 8 * 60_000;
    const cands = ["ADAUSDT", "ARBUSDT", "BTCUSDT", "TRXUSDT"].map(
      (sym) =>
        evaluateExp10OnDailyClose({
          symbol: sym,
          candles1d: bars,
          livePriceAtEval: lastBar.close + 0.5,
          livePriceTimestampMs: evalTimeMs - 1000,
          configurationHash: EXP10_FROZEN_CONFIG_HASH,
          experimentStartedAtMs: lastBar.openTime,
          evalTimeMs
        }).signal!
    );

    const { accepted, rejected } = allocateExp10SignalsWithPortfolioCaps(cands, [
      { symbol: "ADAUSDT", direction: "LONG" }
    ]);
    expect(accepted.map((a) => a.symbol)).toEqual(["ARBUSDT"]);
    expect(rejected.map((r) => `${r.signal.symbol}:${r.rejectionReason}`)).toEqual([
      "ADAUSDT:SYMBOL_ALREADY_OPEN",
      "BTCUSDT:PORTFOLIO_MAX_SAME_DIR",
      "TRXUSDT:PORTFOLIO_MAX_SAME_DIR"
    ]);
  });

  it("resolves AMBIGUOUS_SL conservatively and computes dual 20/30bps + 8h funding", () => {
    const bars = makeTrend1dBars(110);
    const sigBar = bars[bars.length - 1]!;
    const evalTimeMs = sigBar.openTime + DAY_MS + 8 * 60_000;
    const evalRes = evaluateExp10OnDailyClose({
      symbol: "ETHUSDT",
      candles1d: bars,
      livePriceAtEval: sigBar.close + 0.5,
      livePriceTimestampMs: evalTimeMs - 1000,
      configurationHash: EXP10_FROZEN_CONFIG_HASH,
      experimentStartedAtMs: sigBar.openTime,
      evalTimeMs
    });
    const sig = evalRes.signal!;
    const futureBar: DonchianBarInput = {
      openTime: sigBar.openTime + DAY_MS,
      closeTime: sigBar.openTime + 2 * DAY_MS - 1,
      open: sig.entryPrice,
      high: sig.targetPrice + 10,
      low: sig.stopLossPrice - 10,
      close: sig.entryPrice,
      volume: 1000,
      complete: true
    };
    const out = resolveExp10OutcomeDualCost({
      direction: sig.direction,
      entryPrice: sig.entryPrice,
      stopLossPrice: sig.stopLossPrice,
      targetPrice: sig.targetPrice,
      stopDistancePct: sig.stopDistancePct,
      signalCandleOpenTime: sig.candleOpenTime,
      subsequentClosedCandles1d: [futureBar]
    });
    expect(out.resolved).toBe(true);
    expect(out.exitReason).toBe("AMBIGUOUS_SL");
    expect(out.grossR).toBe(-1.0);
    expect(out.fundingBps).toBe(3.0);
    expect(out.netR30bps!).toBeLessThan(out.netR20bps!);
  });

  it("computes prospective-only analytics and TRXUSDT concentration excluding rejected/open rows", () => {
    const analytics = summarizeExp10ProspectiveAnalytics([
      {
        symbol: "TRXUSDT",
        decision: "ACCEPTED",
        outcomeStatus: "RESOLVED_TP",
        grossR: 3.0,
        netR20bps: 2.8,
        netR30bps: 2.75,
        evaluationTimestampMs: BASE_MS,
        regime: "TREND_UP"
      },
      {
        symbol: "BTCUSDT",
        decision: "ACCEPTED",
        outcomeStatus: "RESOLVED_SL",
        grossR: -1.0,
        netR20bps: -1.1,
        netR30bps: -1.13,
        evaluationTimestampMs: BASE_MS + DAY_MS,
        regime: "RANGE"
      },
      {
        symbol: "ETHUSDT",
        decision: "ACCEPTED",
        outcomeStatus: "PENDING_OUTCOME",
        grossR: null,
        netR20bps: null,
        netR30bps: null,
        evaluationTimestampMs: BASE_MS + 2 * DAY_MS
      },
      {
        symbol: "SOLUSDT",
        decision: "REJECTED",
        outcomeStatus: "REJECTED",
        grossR: null,
        netR20bps: null,
        netR30bps: null,
        evaluationTimestampMs: BASE_MS + 2 * DAY_MS
      }
    ]);
    expect(analytics.eligibleSignals).toBe(4);
    expect(analytics.acceptedSignals).toBe(3);
    expect(analytics.rejectedSignals).toBe(1);
    expect(analytics.openPositions).toBe(1);
    expect(analytics.completedTrades).toBe(2);
    expect(analytics.concentration.topSymbol).toBe("TRXUSDT");
    expect(analytics.concentration.trxUsdtNetR20bps).toBe(2.8);
    expect(analytics.concentration.expectancy20bpsExcludingTopSymbolR).toBe(-1.1);
  });
});
