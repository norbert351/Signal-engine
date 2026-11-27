import { describe, expect, it, vi, beforeEach } from "vitest";

const state = vi.hoisted(() => ({
  candidates: [] as Array<Record<string, unknown>>,
  existingTrade: null as Record<string, unknown> | null,
  bars: [] as Array<Record<string, unknown>>,
  lastBar: null as Record<string, unknown> | null,
  ltfBars: [] as Array<Record<string, unknown>>,
  updatedTrades: [] as Array<Record<string, unknown>>,
  updatedSignals: [] as Array<Record<string, unknown>>,
  insertedEvents: [] as Array<Record<string, unknown>>
}));

vi.mock("@signal-engine/database", () => {
  const makeSelectChain = (tableRef: unknown) => {
    const chain = {
      from: (tbl: unknown) => makeSelectChain(tbl),
      where: () => chain,
      orderBy: () => chain,
      limit: () => chain,
      for: () => chain,
      then: (resolve: (val: unknown) => void) => {
        if (tableRef === "signals") return resolve(state.candidates);
        if (tableRef === "paperTrades") return resolve(state.existingTrade ? [state.existingTrade] : []);
        if (tableRef === "candles") {
          if (state.bars.length > 0) {
            const out = state.bars;
            state.bars = [];
            return resolve(out);
          }
          if (state.ltfBars.length > 0) {
            const out = state.ltfBars;
            state.ltfBars = [];
            return resolve(out);
          }
          return resolve(state.lastBar ? [state.lastBar] : []);
        }
        return resolve([]);
      }
    };
    return chain;
  };
  const tx = {
    select: () => makeSelectChain("signals"),
    update: (tbl: unknown) => ({
      set: (values: Record<string, unknown>) => ({
        where: async () => {
          if (tbl === "paperTrades") state.updatedTrades.push(values);
          if (tbl === "signals") state.updatedSignals.push(values);
        }
      })
    }),
    insert: (tbl: unknown) => ({
      values: (values: Record<string, unknown>) => ({
        onConflictDoNothing: async () => {
          if (tbl === "signalEvents") state.insertedEvents.push(values);
        }
      })
    })
  };
  return {
    db: {
      select: () => makeSelectChain("signals"),
      transaction: async (fn: (t: typeof tx) => Promise<unknown>) => fn(tx)
    },
    candles: "candles",
    paperTrades: "paperTrades",
    signalEvents: "signalEvents",
    signals: "signals"
  };
});

vi.mock("@signal-engine/database/scanner-repository", () => ({
  enqueueNotification: vi.fn(async () => undefined)
}));

import { processPaperTrades } from "./paper-tracker.js";

describe("processPaperTrades lifecycle fixes", () => {
  beforeEach(() => {
    state.candidates = [];
    state.existingTrade = null;
    state.bars = [];
    state.lastBar = null;
    state.ltfBars = [];
    state.updatedTrades = [];
    state.updatedSignals = [];
    state.insertedEvents = [];
  });

  it("expires open paper trades past expiresAt even when bars.length === 0", async () => {
    const past = new Date(Date.now() - 60_000);
    const sig = {
      id: "sig-exp",
      instrumentId: "inst-1",
      symbol: "BTCUSDT",
      market: "crypto_perpetual",
      timeframe: "1h",
      direction: "LONG",
      status: "ACTIVE",
      stopLoss: "95",
      targets: [{ price: "110", allocationPct: 100 }],
      expiresAt: past,
      publishedAt: new Date(past.getTime() - 3_600_000)
    };
    state.candidates = [sig];
    state.existingTrade = {
      id: "pt-1",
      signalId: "sig-exp",
      status: "OPEN",
      entryPrice: "100",
      entryTime: new Date(past.getTime() - 1_800_000),
      targetIndex: 0,
      remainingPct: "100",
      realizedReturn: "0",
      processedThrough: past,
      costBps: "12",
      fundingBpsPer8h: "0"
    };
    state.lastBar = { close: "101", closeTime: past };

    const res = await processPaperTrades();
    expect(res.closed).toBe(1);
    expect(state.updatedSignals.some((s) => s.status === "EXPIRED")).toBe(true);
    expect(state.updatedTrades[0]?.outcome).toBe("expired");
  });

  it("leaves exitPrice and netReturn null on AMBIGUOUS intrabar outcome", async () => {
    const now = Date.now();
    const sig = {
      id: "sig-amb",
      instrumentId: "inst-1",
      symbol: "BTCUSDT",
      market: "crypto_perpetual",
      timeframe: "1h",
      direction: "LONG",
      status: "ACTIVE",
      stopLoss: "95",
      targets: [{ price: "110", allocationPct: 100 }],
      expiresAt: new Date(now + 3_600_000),
      publishedAt: new Date(now - 7_200_000)
    };
    state.candidates = [sig];
    state.existingTrade = {
      id: "pt-2",
      signalId: "sig-amb",
      status: "OPEN",
      entryPrice: "100",
      entryTime: new Date(now - 3_600_000),
      targetIndex: 0,
      remainingPct: "100",
      realizedReturn: "0",
      processedThrough: new Date(now - 3_600_000),
      costBps: "12",
      fundingBpsPer8h: "0"
    };
    state.bars = [
      {
        open: "100",
        high: "112",
        low: "94",
        close: "105",
        openTime: new Date(now - 3_500_000),
        closeTime: new Date(now - 60_000)
      }
    ];
    state.ltfBars = [];

    const res = await processPaperTrades();
    expect(res.closed).toBe(1);
    expect(state.updatedSignals.some((s) => s.status === "AMBIGUOUS")).toBe(true);
    expect(state.updatedTrades[0]?.outcome).toBe("ambiguous_intrabar");
    expect(state.updatedTrades[0]?.exitPrice).toBeNull();
    expect(state.updatedTrades[0]?.netReturn).toBeNull();
  });

  it("fills stop-loss on remaining 50% after LTF-resolved TP1 on the same bar", async () => {
    const now = Date.now();
    const sig = {
      id: "sig-ltf",
      instrumentId: "inst-1",
      symbol: "BTCUSDT",
      market: "crypto_perpetual",
      timeframe: "1h",
      direction: "LONG",
      status: "ACTIVE",
      stopLoss: "95",
      targets: [
        { price: "105", allocationPct: 50 },
        { price: "115", allocationPct: 50 }
      ],
      expiresAt: new Date(now + 3_600_000),
      publishedAt: new Date(now - 7_200_000)
    };
    state.candidates = [sig];
    state.existingTrade = {
      id: "pt-3",
      signalId: "sig-ltf",
      status: "OPEN",
      entryPrice: "100",
      entryTime: new Date(now - 3_600_000),
      targetIndex: 0,
      remainingPct: "100",
      realizedReturn: "0",
      processedThrough: new Date(now - 3_600_000),
      costBps: "0",
      fundingBpsPer8h: "0"
    };
    state.bars = [
      {
        open: "100",
        high: "106",
        low: "94",
        close: "94",
        openTime: new Date(now - 3_500_000),
        closeTime: new Date(now - 60_000)
      }
    ];
    state.ltfBars = [
      { high: "106", low: "99", closeTime: new Date(now - 3_000_000) },
      { high: "101", low: "94", closeTime: new Date(now - 2_000_000) }
    ];

    const res = await processPaperTrades();
    expect(res.closed).toBe(1);
    expect(res.partialExits).toBe(1);
    expect(state.updatedSignals.some((s) => s.status === "TARGET_1_HIT")).toBe(true);
    expect(state.updatedSignals.some((s) => s.status === "STOP_LOSS_HIT")).toBe(true);
    expect(state.updatedTrades[0]?.remainingPct).toBe("0");
    expect(state.updatedTrades[0]?.outcome).toBe("stop");
  });
});
