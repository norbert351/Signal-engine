import { pricePrecisionFor, type Candle, type Direction } from "./index.js";
import { analyzeMarketStructure, atr, bollinger, isRangeBound, supportResistance, trendFromEma } from "./indicators.js";
import { analyzeLiquidity } from "./market-structure.js";
import { deterministicHexHash } from "./news-intelligence.js";

export const EVENT_DETECTION_VERSION = "evt-v1" as const;

export type CanonicalMarketEventType =
  | "BREAK_OF_STRUCTURE"
  | "CHANGE_OF_CHARACTER"
  | "LIQUIDITY_SWEEP"
  | "EQUAL_HIGHS"
  | "EQUAL_LOWS"
  | "SUPPORT_REJECTION"
  | "RESISTANCE_REJECTION"
  | "SUPPLY_ZONE_CREATED"
  | "DEMAND_ZONE_CREATED"
  | "VOLATILITY_EXPANSION"
  | "RANGE_BREAKOUT"
  | "TREND_TRANSITION";

export type MarketEventState =
  | "DETECTED"
  | "CONFIRMED"
  | "ACTIVE"
  | "CONSUMED"
  | "INVALIDATED"
  | "EXPIRED"
  | "SUPERSEDED";

export const VALID_EVENT_TRANSITIONS: Record<MarketEventState, readonly MarketEventState[]> = {
  DETECTED: ["CONFIRMED", "INVALIDATED", "EXPIRED", "SUPERSEDED"],
  CONFIRMED: ["ACTIVE", "CONSUMED", "INVALIDATED", "EXPIRED", "SUPERSEDED"],
  ACTIVE: ["CONSUMED", "INVALIDATED", "EXPIRED", "SUPERSEDED"],
  CONSUMED: [],
  INVALIDATED: [],
  EXPIRED: [],
  SUPERSEDED: []
};

export type MarketEventTransition = {
  eventKey: string;
  fromState: MarketEventState | null;
  toState: MarketEventState;
  timestamp: number;
  reason: string;
  candleRef?: string;
};

export type CanonicalMarketEvent = {
  eventKey: string;
  instrument: string;
  provider: string;
  eventType: CanonicalMarketEventType;
  direction: Direction | "NEUTRAL";
  timeframe: string;
  originTimestamp: number;
  confirmationTimestamp: number;
  expiresAtTimestamp: number;
  referencePrice: number;
  structuralLevel: number;
  parentEventKey: string | null;
  detectionVersion: string;
  state: MarketEventState;
  metadata: Record<string, unknown>;
};

const TF_MS: Record<string, number> = {
  "1m": 60_000,
  "5m": 300_000,
  "15m": 900_000,
  "1h": 3_600_000,
  "4h": 14_400_000,
  "1d": 86_400_000
};

const EXPIRY_BARS_BY_TYPE: Record<CanonicalMarketEventType, number> = {
  BREAK_OF_STRUCTURE: 24,
  CHANGE_OF_CHARACTER: 16,
  LIQUIDITY_SWEEP: 6,
  EQUAL_HIGHS: 24,
  EQUAL_LOWS: 24,
  SUPPORT_REJECTION: 8,
  RESISTANCE_REJECTION: 8,
  SUPPLY_ZONE_CREATED: 36,
  DEMAND_ZONE_CREATED: 36,
  VOLATILITY_EXPANSION: 6,
  RANGE_BREAKOUT: 12,
  TREND_TRANSITION: 24
};

export function timeframeMs(timeframe: string): number {
  return TF_MS[timeframe] ?? 3_600_000;
}

export function defaultEventExpiryMs(eventType: CanonicalMarketEventType, timeframe: string): number {
  return timeframeMs(timeframe) * (EXPIRY_BARS_BY_TYPE[eventType] ?? 12);
}

export function normalizeEventPrice(symbol: string, price: number): string {
  if (!Number.isFinite(price)) throw new Error("Event price must be finite");
  return price.toFixed(pricePrecisionFor(symbol));
}

export function computeCanonicalEventKey(input: {
  instrument: string;
  provider: string;
  eventType: CanonicalMarketEventType;
  timeframe: string;
  direction: Direction | "NEUTRAL";
  structuralLevel: number;
  originTimestamp: number;
  confirmationTimestamp: number;
  parentEventKey?: string | null;
  detectionVersion?: string;
}): string {
  const version = input.detectionVersion ?? EVENT_DETECTION_VERSION;
  const canonical = [
    input.instrument.toUpperCase(),
    input.provider.toLowerCase(),
    input.eventType,
    input.timeframe,
    input.direction,
    normalizeEventPrice(input.instrument, input.structuralLevel),
    String(input.originTimestamp),
    String(input.confirmationTimestamp),
    input.parentEventKey ?? "none",
    version
  ].join("|");
  return `evt_${deterministicHexHash(canonical).slice(0, 32)}`;
}

export function canTransitionEventState(fromState: MarketEventState | null, toState: MarketEventState): boolean {
  if (fromState === null) return toState === "DETECTED";
  return VALID_EVENT_TRANSITIONS[fromState].includes(toState);
}

export function transitionMarketEvent(
  event: CanonicalMarketEvent,
  toState: MarketEventState,
  timestamp: number,
  reason: string,
  candleRef?: string
): { event: CanonicalMarketEvent; transition: MarketEventTransition } {
  if (!canTransitionEventState(event.state, toState)) {
    throw new Error(`Invalid market event transition: ${event.state} -> ${toState} for ${event.eventKey}`);
  }
  return {
    event: { ...event, state: toState },
    transition: {
      eventKey: event.eventKey,
      fromState: event.state,
      toState,
      timestamp,
      reason,
      ...(candleRef ? { candleRef } : {})
    }
  };
}

export function isEventActiveAt(event: CanonicalMarketEvent, evaluationTimestamp: number): boolean {
  if (event.state === "CONSUMED" || event.state === "INVALIDATED" || event.state === "EXPIRED" || event.state === "SUPERSEDED") {
    return false;
  }
  if (event.confirmationTimestamp > evaluationTimestamp) return false;
  if (evaluationTimestamp > event.expiresAtTimestamp) return false;
  return true;
}

export function createCanonicalEvent(input: {
  instrument: string;
  provider: string;
  eventType: CanonicalMarketEventType;
  direction: Direction | "NEUTRAL";
  timeframe: string;
  originTimestamp: number;
  confirmationTimestamp: number;
  referencePrice: number;
  structuralLevel: number;
  parentEventKey?: string | null;
  detectionVersion?: string;
  state?: MarketEventState;
  metadata?: Record<string, unknown>;
}): CanonicalMarketEvent {
  const detectionVersion = input.detectionVersion ?? EVENT_DETECTION_VERSION;
  const eventKey = computeCanonicalEventKey({
    instrument: input.instrument,
    provider: input.provider,
    eventType: input.eventType,
    timeframe: input.timeframe,
    direction: input.direction,
    structuralLevel: input.structuralLevel,
    originTimestamp: input.originTimestamp,
    confirmationTimestamp: input.confirmationTimestamp,
    parentEventKey: input.parentEventKey ?? null,
    detectionVersion
  });
  return {
    eventKey,
    instrument: input.instrument,
    provider: input.provider,
    eventType: input.eventType,
    direction: input.direction,
    timeframe: input.timeframe,
    originTimestamp: input.originTimestamp,
    confirmationTimestamp: input.confirmationTimestamp,
    expiresAtTimestamp: input.confirmationTimestamp + defaultEventExpiryMs(input.eventType, input.timeframe),
    referencePrice: Number(normalizeEventPrice(input.instrument, input.referencePrice)),
    structuralLevel: Number(normalizeEventPrice(input.instrument, input.structuralLevel)),
    parentEventKey: input.parentEventKey ?? null,
    detectionVersion,
    state: input.state ?? "ACTIVE",
    metadata: input.metadata ?? {}
  };
}

/**
 * Deterministically detects canonical market events from closed candles up to evaluationTimestamp.
 * Never uses scan timestamp in eventKey so repeated scans of the same structural event yield the same identity.
 */
export function detectCanonicalMarketEvents(input: {
  symbol: string;
  provider: string;
  timeframe: string;
  candles: Candle[];
  trendCandles?: Candle[];
  evaluationTimestamp?: number;
  swingLeft?: number;
  swingRight?: number;
}): CanonicalMarketEvent[] {
  const evalTs = input.evaluationTimestamp ?? input.candles.at(-1)?.closeTime ?? 0;
  const closed = input.candles.filter((c) => c.complete && c.closeTime <= evalTs).sort((a, b) => a.closeTime - b.closeTime);
  if (closed.length < 30) return [];

  const left = input.swingLeft ?? 2;
  const right = input.swingRight ?? 2;
  const events: CanonicalMarketEvent[] = [];
  const seenKeys = new Set<string>();
  const push = (ev: CanonicalMarketEvent) => {
    if (!seenKeys.has(ev.eventKey)) {
      seenKeys.add(ev.eventKey);
      events.push(ev);
    }
  };

  // 1. Structural breaks (BOS / CHoCH) on a stable trailing window
  const structWindow = closed.slice(-80);
  const struct = analyzeMarketStructure(structWindow, left, right);
  for (const se of struct.events) {
    if (se.type === "BOS_UP" || se.type === "BOS_DOWN") {
      push(
        createCanonicalEvent({
          instrument: input.symbol,
          provider: input.provider,
          eventType: "BREAK_OF_STRUCTURE",
          direction: se.type === "BOS_UP" ? "LONG" : "SHORT",
          timeframe: input.timeframe,
          originTimestamp: se.time,
          confirmationTimestamp: se.confirmedAtTime ?? se.time,
          referencePrice: se.price,
          structuralLevel: se.price,
          metadata: { rawType: se.type, barIndex: se.index }
        })
      );
    } else if (se.type === "CHOCH_UP" || se.type === "CHOCH_DOWN") {
      push(
        createCanonicalEvent({
          instrument: input.symbol,
          provider: input.provider,
          eventType: "CHANGE_OF_CHARACTER",
          direction: se.type === "CHOCH_UP" ? "LONG" : "SHORT",
          timeframe: input.timeframe,
          originTimestamp: se.time,
          confirmationTimestamp: se.confirmedAtTime ?? se.time,
          referencePrice: se.price,
          structuralLevel: se.price,
          metadata: { rawType: se.type, barIndex: se.index }
        })
      );
    }
  }

  // 2. Liquidity sweeps & EQH/EQL
  const liq = analyzeLiquidity(structWindow, left, right, 0.002, 30);
  for (const lvl of liq.levels) {
    if (lvl.type === "EQH" || lvl.type === "EQL") {
      push(
        createCanonicalEvent({
          instrument: input.symbol,
          provider: input.provider,
          eventType: lvl.type === "EQH" ? "EQUAL_HIGHS" : "EQUAL_LOWS",
          direction: lvl.type === "EQH" ? "SHORT" : "LONG",
          timeframe: input.timeframe,
          originTimestamp: lvl.confirmedAtTime,
          confirmationTimestamp: lvl.confirmedAtTime,
          referencePrice: lvl.price,
          structuralLevel: lvl.price,
          metadata: { touches: lvl.touches, side: lvl.side }
        })
      );
    }
  }
  for (const sweep of liq.sweeps) {
    push(
      createCanonicalEvent({
        instrument: input.symbol,
        provider: input.provider,
        eventType: "LIQUIDITY_SWEEP",
        direction: sweep.side === "sellside" ? "LONG" : "SHORT",
        timeframe: input.timeframe,
        originTimestamp: sweep.sweepTime,
        confirmationTimestamp: sweep.sweepTime,
        referencePrice: sweep.closePrice,
        structuralLevel: sweep.levelPrice,
        metadata: { levelType: sweep.levelType, outcome: sweep.outcome, wickExtreme: sweep.wickExtreme }
      })
    );
  }

  // 3. Volatility expansion on latest closed candle
  const last = closed.at(-1)!;
  const atrSeries = atr(closed, 14);
  const atrNow = atrSeries.at(-1);
  const atrHist = atrSeries.slice(-21, -1).filter((v): v is number => v !== null);
  if (atrNow && atrHist.length >= 10) {
    const avgAtr = atrHist.reduce((a, b) => a + b, 0) / atrHist.length;
    const bb = bollinger(closed.map((c) => c.close), 20, 2);
    const upper = bb.upper.at(-1);
    const lower = bb.lower.at(-1);
    if (avgAtr > 0 && atrNow / avgAtr >= 1.5 && upper !== null && upper !== undefined && lower !== null && lower !== undefined) {
      if (last.close > upper || last.close < lower) {
        push(
          createCanonicalEvent({
            instrument: input.symbol,
            provider: input.provider,
            eventType: "VOLATILITY_EXPANSION",
            direction: last.close > upper ? "LONG" : "SHORT",
            timeframe: input.timeframe,
            originTimestamp: last.closeTime,
            confirmationTimestamp: last.closeTime,
            referencePrice: last.close,
            structuralLevel: last.close > upper ? upper : lower,
            metadata: { atrExpansion: Number((atrNow / avgAtr).toFixed(4)) }
          })
        );
      }
    }
  }

  // 4. Range breakout on prior 20-bar box
  if (closed.length >= 23) {
    const box = closed.slice(-22, -2);
    const breakoutBar = closed.at(-2)!;
    const ceiling = Math.max(...box.map((c) => c.high));
    const floor = Math.min(...box.map((c) => c.low));
    const rng = isRangeBound(closed.slice(-22, -2), 20, 5);
    if (rng.isRange || breakoutBar.close > ceiling || breakoutBar.close < floor) {
      if (breakoutBar.close > ceiling) {
        push(
          createCanonicalEvent({
            instrument: input.symbol,
            provider: input.provider,
            eventType: "RANGE_BREAKOUT",
            direction: "LONG",
            timeframe: input.timeframe,
            originTimestamp: breakoutBar.closeTime,
            confirmationTimestamp: breakoutBar.closeTime,
            referencePrice: breakoutBar.close,
            structuralLevel: ceiling,
            metadata: { rangeHigh: ceiling, rangeLow: floor }
          })
        );
      } else if (breakoutBar.close < floor) {
        push(
          createCanonicalEvent({
            instrument: input.symbol,
            provider: input.provider,
            eventType: "RANGE_BREAKOUT",
            direction: "SHORT",
            timeframe: input.timeframe,
            originTimestamp: breakoutBar.closeTime,
            confirmationTimestamp: breakoutBar.closeTime,
            referencePrice: breakoutBar.close,
            structuralLevel: floor,
            metadata: { rangeHigh: ceiling, rangeLow: floor }
          })
        );
      }
    }
  }

  // 5. Support / Resistance rejection on latest closed candle
  const sr = supportResistance(closed, 120, 0.005);
  const tol = (atrNow ?? last.close * 0.01) * 0.5;
  const sup = sr.supports.find((s) => last.low <= s.price + tol && last.close > s.price && last.close > last.open);
  if (sup) {
    push(
      createCanonicalEvent({
        instrument: input.symbol,
        provider: input.provider,
        eventType: "SUPPORT_REJECTION",
        direction: "LONG",
        timeframe: input.timeframe,
        originTimestamp: last.closeTime,
        confirmationTimestamp: last.closeTime,
        referencePrice: last.close,
        structuralLevel: sup.price,
        metadata: { touches: sup.touches }
      })
    );
  }
  const res = sr.resistances.find((r) => last.high >= r.price - tol && last.close < r.price && last.close < last.open);
  if (res) {
    push(
      createCanonicalEvent({
        instrument: input.symbol,
        provider: input.provider,
        eventType: "RESISTANCE_REJECTION",
        direction: "SHORT",
        timeframe: input.timeframe,
        originTimestamp: last.closeTime,
        confirmationTimestamp: last.closeTime,
        referencePrice: last.close,
        structuralLevel: res.price,
        metadata: { touches: res.touches }
      })
    );
  }

  // 6. Higher-timeframe trend transition if trendCandles provided
  if (input.trendCandles && input.trendCandles.length >= 52) {
    const closedTrend = input.trendCandles.filter((c) => c.complete && c.closeTime <= evalTs).sort((a, b) => a.closeTime - b.closeTime);
    if (closedTrend.length >= 52) {
      const prevTrend = trendFromEma(closedTrend.slice(0, -1), 20, 50);
      const currTrend = trendFromEma(closedTrend, 20, 50);
      const latestTrendBar = closedTrend.at(-1)!;
      if (currTrend !== prevTrend && currTrend !== "range") {
        push(
          createCanonicalEvent({
            instrument: input.symbol,
            provider: input.provider,
            eventType: "TREND_TRANSITION",
            direction: currTrend === "up" ? "LONG" : "SHORT",
            timeframe: input.timeframe,
            originTimestamp: latestTrendBar.closeTime,
            confirmationTimestamp: latestTrendBar.closeTime,
            referencePrice: latestTrendBar.close,
            structuralLevel: latestTrendBar.close,
            metadata: { fromTrend: prevTrend, toTrend: currTrend }
          })
        );
      }
    }
  }

  return events.sort((a, b) => a.confirmationTimestamp - b.confirmationTimestamp);
}
