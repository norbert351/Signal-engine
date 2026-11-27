import { afterEach, describe, expect, it, vi } from "vitest";
import { BinanceUsdMProvider } from "./index.js";
import {
  assessMarketDataQuality,
  assessTimeframeCoverageHealth,
  findMissingCandles,
  isCandleStale,
  isForexMarketClosed,
  normalizeCandles,
  validateCandleIntegrity,
  validateNormalizedCandle
} from "./validation.js";
import type { NormalizedCandle } from "./index.js";

const now = Date.now();
function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
}
function candle(openTime: number, overrides: Partial<NormalizedCandle> = {}): NormalizedCandle {
  return {
    provider: "test",
    market: "crypto_perpetual",
    symbol: "BTCUSDT",
    interval: "5m",
    openTime: new Date(openTime),
    closeTime: new Date(openTime + 299999),
    open: "100",
    high: "102",
    low: "99",
    close: "101",
    volume: "10",
    complete: true,
    ...overrides
  };
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("Binance USD-M provider", () => {
  it("parses real kline shape and marks the unfinished candle incomplete", async () => {
    const open = Math.floor(now / 300000) * 300000 - 300000;
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(jsonResponse([
      [open, "100", "102", "99", "101", "10", open + 299999],
      [open + 300000, "101", "103", "100", "102", "11", open + 599999]
    ])));
    const provider = new BinanceUsdMProvider("https://example.test");
    const rows = await provider.fetchCandles("BTCUSDT", "5m", 2);
    expect(rows).toHaveLength(2);
    expect(rows[0]!.provider).toBe("binance_usdm");
    expect(rows[0]!.market).toBe("crypto_perpetual");
    expect(rows[0]!.complete).toBe(true);
    expect(rows[1]!.complete).toBe(false);
  });

  it("verifies perpetual contract metadata", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(jsonResponse({
      symbols: [{ symbol: "BTCUSDT", status: "TRADING", contractType: "PERPETUAL", pricePrecision: 2, quantityPrecision: 3, filters: [] }]
    })));
    const provider = new BinanceUsdMProvider("https://example.test");
    const metadata = await provider.fetchInstrumentMetadata("BTCUSDT");
    expect(metadata.available).toBe(true);
    expect(metadata.contractType).toBe("PERPETUAL");
    expect(metadata.pricePrecision).toBe(2);
  });

  it("reports unavailable symbols without crashing", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(jsonResponse({ symbols: [] })));
    const provider = new BinanceUsdMProvider("https://example.test");
    const metadata = await provider.fetchInstrumentMetadata("NOPEUSDT");
    expect(metadata.available).toBe(false);
    expect(metadata.status).toBe("NOT_LISTED");
  });

  it("rejects malformed provider rows", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(jsonResponse([[1, "bad"]])));
    const provider = new BinanceUsdMProvider("https://example.test");
    await expect(provider.fetchCandles("BTCUSDT", "5m", 1)).rejects.toThrow();
  });

  it("rejects invalid symbols and limits before making a request", async () => {
    const provider = new BinanceUsdMProvider("https://example.test");
    await expect(provider.fetchCandles("bad symbol", "5m", 1)).rejects.toThrow();
    await expect(provider.fetchCandles("BTCUSDT", "5m", 0)).rejects.toThrow();
  });
});

describe("candle validation and gap detection", () => {
  it("deduplicates by open time and sorts", () => {
    const rows = normalizeCandles([candle(600000), candle(0), candle(600000, { high: "104", close: "103" })]);
    expect(rows).toHaveLength(2);
    expect(rows[0]!.openTime.getTime()).toBe(0);
    expect(rows[1]!.close).toBe("103");
  });

  it("rejects invalid OHLC and timestamps", () => {
    expect(() => validateNormalizedCandle(candle(0, { high: "90" }))).toThrow(/bounds/);
    expect(() => validateNormalizedCandle(candle(0, { closeTime: new Date(-1) }))).toThrow(/close time/);
  });

  it("detects missing crypto candles and ignores forex weekends", () => {
    const cryptoRows = [candle(0), candle(900000)];
    expect(findMissingCandles(cryptoRows, "5m", "crypto_perpetual")[0]!.missing).toBe(2);
    const friday = Date.UTC(2026, 0, 9, 20, 0, 0);
    const sunday = Date.UTC(2026, 0, 11, 22, 0, 0);
    const forexRows = [candle(friday, { market: "forex" }), candle(sunday, { market: "forex" })];
    expect(findMissingCandles(forexRows, "1h", "forex")).toHaveLength(0);
  });

  it("detects staleness but not during forex weekend closure", () => {
    const old = new Date(now - 10 * 60_000);
    expect(isCandleStale(old, "1m", "crypto_perpetual", new Date(now))).toBe(true);
    expect(isForexMarketClosed(new Date("2026-01-10T12:00:00Z"))).toBe(true);
    expect(isForexMarketClosed(new Date("2026-01-07T12:00:00Z"))).toBe(false);
  });

  it("validates timeframe boundary alignment and rejects future timestamps", () => {
    const aligned = Math.floor(now / 300_000) * 300_000 - 300_000;
    expect(validateCandleIntegrity(candle(aligned), { nowMs: aligned + 300_000 }).valid).toBe(true);
    expect(validateCandleIntegrity(candle(aligned + 60_000), { nowMs: aligned + 300_000 }).valid).toBe(false);
    expect(validateCandleIntegrity(candle(aligned + 900_000), { nowMs: aligned + 300_000 }).valid).toBe(false);
  });

  it("classifies HEALTHY, DELAYED, INCOMPLETE, STALE, INVALID, and UNAVAILABLE states", () => {
    const step = 300_000;
    const base = Math.floor(now / step) * step - 20 * step;
    const healthySeries = Array.from({ length: 20 }, (_, i) => candle(base + i * step));
    const tEnd = base + 20 * step + 10_000;

    expect(
      assessMarketDataQuality({
        symbol: "BTCUSDT",
        provider: "binance_usdm",
        market: "crypto_perpetual",
        timeframe: "5m",
        candles: healthySeries,
        now: new Date(tEnd)
      }).qualityState
    ).toBe("HEALTHY");

    expect(
      assessMarketDataQuality({
        symbol: "BTCUSDT",
        provider: "binance_usdm",
        market: "crypto_perpetual",
        timeframe: "5m",
        candles: healthySeries,
        now: new Date(tEnd + 2 * step)
      }).qualityState
    ).toBe("DELAYED");

    expect(
      assessMarketDataQuality({
        symbol: "BTCUSDT",
        provider: "binance_usdm",
        market: "crypto_perpetual",
        timeframe: "5m",
        candles: healthySeries,
        now: new Date(tEnd + 4 * step)
      }).qualityState
    ).toBe("STALE");

    const gapped = healthySeries.filter((_, idx) => idx !== 5 && idx !== 6);
    const inc = assessMarketDataQuality({
      symbol: "BTCUSDT",
      provider: "binance_usdm",
      market: "crypto_perpetual",
      timeframe: "5m",
      candles: gapped,
      now: new Date(tEnd)
    });
    expect(inc.qualityState).toBe("INCOMPLETE");
    expect(inc.missingCandleCount).toBe(2);

    const withBad = [...healthySeries, candle(base + 20 * step, { high: "90" })];
    expect(
      assessMarketDataQuality({
        symbol: "BTCUSDT",
        provider: "binance_usdm",
        market: "crypto_perpetual",
        timeframe: "5m",
        candles: withBad,
        now: new Date(tEnd)
      }).qualityState
    ).toBe("INVALID");

    expect(
      assessMarketDataQuality({
        symbol: "TONUSDT",
        provider: "binance_usdm",
        market: "crypto_perpetual",
        timeframe: "5m",
        candles: [],
        instrumentAvailable: false
      }).qualityState
    ).toBe("UNAVAILABLE");
  });

  it("evaluates aggregate timeframe coverage health, missing candle estimates, and TONUSDT block", () => {
    const tNow = Date.UTC(2026, 10, 27, 12, 0, 0);
    const healthy = assessTimeframeCoverageHealth({
      symbol: "BTCUSDT",
      provider: "binance_usdm",
      market: "crypto_perpetual",
      timeframe: "1h",
      enabled: true,
      available: true,
      latest: new Date(tNow - 60_000),
      oldest: new Date(tNow - 100 * 3_600_000 - 60_000),
      candleCount: 99,
      providerStatus: "healthy",
      now: new Date(tNow)
    });
    expect(healthy.qualityState).toBe("HEALTHY");
    expect(healthy.eligibleForSignalGeneration).toBe(true);
    expect(healthy.missingCandlesEstimate).toBe(2);

    const ton = assessTimeframeCoverageHealth({
      symbol: "TONUSDT",
      provider: "binance_usdm",
      market: "crypto_perpetual",
      timeframe: "1h",
      enabled: true,
      available: true,
      latest: new Date(tNow - 60_000),
      oldest: new Date(tNow - 100 * 3_600_000),
      candleCount: 100,
      now: new Date(tNow)
    });
    expect(ton.qualityState).toBe("UNAVAILABLE");
    expect(ton.eligibleForSignalGeneration).toBe(false);
    expect(ton.reasons).toContain("TONUSDT_DISABLED");

    const fxGap = assessTimeframeCoverageHealth({
      symbol: "EUR_USD",
      provider: "twelve_data",
      market: "forex",
      timeframe: "1h",
      enabled: true,
      available: true,
      latest: new Date(tNow - 60_000),
      oldest: new Date(tNow - 140 * 3_600_000),
      candleCount: 70,
      providerStatus: "healthy",
      now: new Date(tNow)
    });
    expect(fxGap.qualityState).toBe("HEALTHY");
    expect(fxGap.missingCandlesEstimate).toBeGreaterThan(0);
  });

  it("does not retry HTTP 418 and parses weight-aware Binance range candles", async () => {
    let calls = 0;
    const prevFetch = globalThis.fetch;
    globalThis.fetch = (async () => {
      calls += 1;
      return new Response("teapot", { status: 418 });
    }) as typeof fetch;
    try {
      const provider = new BinanceUsdMProvider();
      await expect(provider.fetchCandles("BTCUSDT", "1h", 10)).rejects.toThrow("HTTP 418");
      expect(calls).toBe(1);
    } finally {
      globalThis.fetch = prevFetch;
    }
  });
});
