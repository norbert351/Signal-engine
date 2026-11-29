import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import {
  DONCHIAN_SWING_CONFIG_HASH,
  DONCHIAN_SWING_PARAMS,
  DONCHIAN_SWING_STRATEGY_ID,
  DONCHIAN_SWING_VERSION,
  computeDonchianCostR,
  donchianAdxSeries,
  donchianAtrSeries,
  donchianEmaSeries,
  evaluateDonchianPortfolio,
  evaluateDonchianSymbol,
  sanitizeDonchianCandles,
  type DonchianBarInput
} from "./donchian-swing.js";

const DAY_MS = 86_400_000;
const BASE_MS = 1_700_000_000_000;

function makeTrendBars(n: number, start = 100, step = 2.0, amp = 0.4): DonchianBarInput[] {
  const out: DonchianBarInput[] = [];
  for (let i = 0; i < n; i++) {
    const close = start + i * step;
    const open = close - 0.5;
    out.push({
      openTime: BASE_MS + i * DAY_MS,
      closeTime: BASE_MS + (i + 1) * DAY_MS - 1,
      open,
      high: close + amp,
      low: open - amp,
      close,
      volume: 1000 + i * 5,
      complete: true
    });
  }
  return out;
}

describe("NX-SWING-1D-DONCHIAN-TREND-V1 (v1.0.0 / 6c454019d7daddf2)", () => {
  it("preserves frozen identifiers and parameters", () => {
    expect(DONCHIAN_SWING_STRATEGY_ID).toBe("NX-SWING-1D-DONCHIAN-TREND-V1");
    expect(DONCHIAN_SWING_VERSION).toBe("1.0.0");
    expect(DONCHIAN_SWING_CONFIG_HASH).toBe("6c454019d7daddf2");
    expect(DONCHIAN_SWING_PARAMS.minStopDistancePct).toBe(0.03);
    expect(DONCHIAN_SWING_PARAMS.rrTarget).toBe(3.0);
  });

  it("computes EMA, Wilder ATR, and Wilder ADX deterministically", () => {
    const ema = donchianEmaSeries([10, 11, 12], 2);
    expect(ema[0]).toBe(10);
    expect(ema[1]).toBeCloseTo(11 * (2 / 3) + 10 * (1 / 3), 12);

    const bars = makeTrendBars(30).map((b) => ({
      openTime: b.openTime,
      open: b.open,
      high: b.high,
      low: b.low,
      close: b.close,
      volume: 1000
    }));
    const atr = donchianAtrSeries(bars, 14);
    const adx = donchianAdxSeries(bars, 14);
    expect(atr).toHaveLength(30);
    expect(adx).toHaveLength(30);
    expect(atr[29]).toBeGreaterThan(0);
    expect(adx[29]).toBeGreaterThan(50);
  });

  it("rejects incomplete, invalid OHLC, duplicate, and insufficient candles deterministically", () => {
    const raw = makeTrendBars(105);
    raw[10]!.complete = false;
    raw[20]!.high = raw[20]!.close - 5;
    raw.splice(31, 0, { ...raw[30]! }); // duplicate openTime

    const { bars, rejections } = sanitizeDonchianCandles("BTCUSDT", raw);
    expect(bars).toHaveLength(103);
    expect(rejections.map((r) => r.reason)).toEqual(["INCOMPLETE_CANDLE", "INVALID_OHLC", "DUPLICATE_CANDLE"]);

    const shortRes = evaluateDonchianSymbol("BTCUSDT", makeTrendBars(80));
    expect(shortRes.trades).toHaveLength(0);
    expect(shortRes.rejections.some((r) => r.reason === "INSUFFICIENT_CANDLES")).toBe(true);
  });

  it("prevents lookahead: future candles cannot alter earlier trade entries", () => {
    const full = makeTrendBars(140);
    const truncated = full.slice(0, 110);
    const resFull = evaluateDonchianSymbol("BTCUSDT", full);
    const resTrunc = evaluateDonchianSymbol("BTCUSDT", truncated);

    const fullFirst = resFull.trades[0]!;
    const truncFirst = resTrunc.trades[0]!;
    expect(fullFirst).toBeDefined();
    expect(truncFirst.signalTime).toBe(fullFirst.signalTime);
    expect(truncFirst.entryTime).toBe(fullFirst.entryTime);
    expect(truncFirst.entryPrice).toBe(fullFirst.entryPrice);
    expect(truncFirst.stopLoss).toBe(fullFirst.stopLoss);
  });

  it("resolves same-bar SL+TP collision conservatively as AMBIGUOUS_SL and computes 20/30bps + funding", () => {
    const bars = makeTrendBars(120);
    bars[62]!.open = 224.0;
    bars[62]!.high = 350.0;
    bars[62]!.low = 100.0;
    const res = evaluateDonchianSymbol("SUIUSDT", bars);
    const ambig = res.trades.find((t) => t.exitReason === "AMBIGUOUS_SL");
    expect(ambig).toBeDefined();
    expect(ambig!.grossR).toBe(-1.0);

    // 1d holdBars=1 -> holdHours=24 -> funding=3bps; total=23bps on 3% stop => 0.0023 / 0.03
    const costR = computeDonchianCostR(0.03, 1, 20, 1.0);
    expect(costR).toBeCloseTo(0.0023 / 0.03, 12);
  });

  it("enforces portfolio caps (max 5 open, max 2 same-direction) and is reproducible across runs", () => {
    const syms = ["A1", "A2", "A3", "A4", "A5", "A6"].map((s, idx) =>
      evaluateDonchianSymbol(s, makeTrendBars(125, 100 + idx * 5))
    );
    const port1 = evaluateDonchianPortfolio(syms);
    const port2 = evaluateDonchianPortfolio(syms);
    expect(port1).toEqual(port2);
    expect(port1.rejections.some((r) => r.reason === "PORTFOLIO_MAX_SAME_DIR")).toBe(true);
    expect(port1.cappedTrades.length).toBeLessThan(port1.rawTrades.length);
  });

  it("executes the shared fixture bundle cleanly and deterministically", () => {
    const fixPath = resolve(process.cwd(), "../../research/crypto_next_generation/fixtures/donchian_parity_fixtures.json");
    const bundle = JSON.parse(readFileSync(fixPath, "utf8")) as {
      configHash: string;
      singleSymbolCases: Array<{ id: string; symbol: string; bars: DonchianBarInput[] }>;
      portfolioCase: { id: string; symbols: Record<string, DonchianBarInput[]> };
    };
    expect(bundle.configHash).toBe(DONCHIAN_SWING_CONFIG_HASH);
    for (const c of bundle.singleSymbolCases) {
      const r1 = evaluateDonchianSymbol(c.symbol, c.bars);
      const r2 = evaluateDonchianSymbol(c.symbol, c.bars);
      expect(r1.trades).toEqual(r2.trades);
    }
    const portRes = evaluateDonchianPortfolio(
      Object.entries(bundle.portfolioCase.symbols).map(([sym, bars]) => evaluateDonchianSymbol(sym, bars))
    );
    expect(portRes.cappedTrades.length).toBe(21);
  });
});
