import type { Candle, Direction } from "./index.js";
import { atr } from "./indicators.js";
import { deterministicHexHash } from "./news-intelligence.js";

export const CRASH_CLUSTER_VERSION = "crash-cluster-v1" as const;

export type CrashClusterState =
  | "DETECTED"
  | "FORMING"
  | "CONFIRMED"
  | "ACTIVE"
  | "COOLDOWN"
  | "EXPIRED"
  | "INVALIDATED";

export type CrashClusterSeverity = "LOW" | "MODERATE" | "HIGH" | "EXTREME";

export type CausalShockEventInput = {
  eventKey: string;
  symbol: string;
  timeframe: string;
  direction: Direction;
  evaluationTimestamp: number;
  atrPct: number;
  rangeAtrRatio: number;
  threeBarReturnAtr: number;
  btcCorrelation60: number | null;
  btcLedShock: boolean;
};

export type CrashClusterRecord = {
  clusterId: string;
  clusterVersion: typeof CRASH_CLUSTER_VERSION;
  detectionTimestamp: number;
  firstEventTimestamp: number;
  lastEventTimestamp: number;
  expiresAtTimestamp: number;
  shockDirection: Direction;
  severity: CrashClusterSeverity;
  state: CrashClusterState;
  formationReason: string;
  btcLed: boolean;
  memberSymbols: string[];
  memberEventKeys: string[];
  maxConcurrentMembers: number;
  avgBtcCorrelation: number | null;
  meanAtrPct: number;
  featureSnapshotHash: string;
};

export type ShockSeverityThresholds = {
  moderateAtrPct: number;
  highAtrPct: number;
  extremeAtrPct: number;
};

/** Default thresholds derived from 1h training partition (2025-11-20..2026-05-21), never tuned on OOS. */
export const DEFAULT_SHOCK_SEVERITY_THRESHOLDS: ShockSeverityThresholds = {
  moderateAtrPct: 0.9,
  highAtrPct: 1.5,
  extremeAtrPct: 2.3
};

export function classifyShockSeverity(
  memberCount: number,
  meanAtrPct: number,
  btcLed: boolean,
  thresholds: ShockSeverityThresholds = DEFAULT_SHOCK_SEVERITY_THRESHOLDS
): CrashClusterSeverity {
  if (memberCount >= 4 && (meanAtrPct >= thresholds.extremeAtrPct || btcLed)) {
    return "EXTREME";
  }
  if (memberCount >= 3 || meanAtrPct >= thresholds.highAtrPct) {
    return "HIGH";
  }
  if (memberCount >= 2 || meanAtrPct >= thresholds.moderateAtrPct) {
    return "MODERATE";
  }
  return "LOW";
}

export function transitionClusterState(input: {
  memberCount: number;
  elapsedSinceLastEventMs: number;
  expiryMs: number;
  cooldownMs: number;
  invalidated?: boolean;
}): CrashClusterState {
  if (input.invalidated) return "INVALIDATED";
  if (input.elapsedSinceLastEventMs > input.expiryMs) return "EXPIRED";
  if (input.elapsedSinceLastEventMs > input.cooldownMs) return "COOLDOWN";
  if (input.memberCount >= 3) return "ACTIVE";
  if (input.memberCount === 2) return "CONFIRMED";
  return input.elapsedSinceLastEventMs === 0 ? "DETECTED" : "FORMING";
}

/**
 * Compute causal shock features at evaluationTimestamp using strictly closed candles <= evaluationTimestamp.
 */
export function computeCausalShockFeatures(input: {
  symbol: string;
  timeframe: string;
  candles: Candle[];
  btcCandles?: Candle[];
  evaluationTimestamp: number;
}): Omit<CausalShockEventInput, "eventKey" | "direction"> | null {
  const closed = input.candles
    .filter((c) => c.complete && c.closeTime <= input.evaluationTimestamp)
    .sort((a, b) => a.openTime - b.openTime);

  if (closed.length < 20) return null;
  const atrSeries = atr(closed, 14);
  const lastAtr = atrSeries.at(-1);
  const last = closed.at(-1)!;
  const prev3 = closed.at(-4);
  if (lastAtr === null || lastAtr === undefined || lastAtr <= 0 || !prev3) return null;

  const atrPct = (lastAtr / last.close) * 100;
  const rangeAtrRatio = (last.high - last.low) / lastAtr;
  const threeBarReturnAtr = (last.close - prev3.close) / lastAtr;

  let btcCorrelation60: number | null = null;
  let btcLedShock = false;
  if (input.btcCandles && input.symbol !== "BTCUSDT") {
    const btcClosed = input.btcCandles
      .filter((c) => c.complete && c.closeTime <= input.evaluationTimestamp)
      .sort((a, b) => a.openTime - b.openTime);
    if (btcClosed.length >= 25) {
      const btcMap = new Map<number, number>();
      for (let i = 1; i < btcClosed.length; i++) {
        const prev = btcClosed[i - 1]!;
        const cur = btcClosed[i]!;
        if (prev.close > 0) btcMap.set(cur.openTime, (cur.close - prev.close) / prev.close);
      }
      const xs: number[] = [];
      const ys: number[] = [];
      const start = Math.max(1, closed.length - 60);
      for (let i = start; i < closed.length; i++) {
        const prev = closed[i - 1]!;
        const cur = closed[i]!;
        const bRet = btcMap.get(cur.openTime);
        if (bRet !== undefined && prev.close > 0) {
          xs.push(bRet);
          ys.push((cur.close - prev.close) / prev.close);
        }
      }
      if (xs.length >= 20) {
        const mx = xs.reduce((a, b) => a + b, 0) / xs.length;
        const my = ys.reduce((a, b) => a + b, 0) / ys.length;
        let num = 0;
        let dx2 = 0;
        let dy2 = 0;
        for (let i = 0; i < xs.length; i++) {
          const dx = xs[i]! - mx;
          const dy = ys[i]! - my;
          num += dx * dy;
          dx2 += dx * dx;
          dy2 += dy * dy;
        }
        const den = Math.sqrt(dx2 * dy2);
        btcCorrelation60 = den > 0 ? Number((num / den).toFixed(4)) : 0;
      }

      const btcAtr = atr(btcClosed, 14).at(-1);
      const btcLast = btcClosed.at(-1)!;
      const btcPrev3 = btcClosed.at(-4);
      if (btcAtr && btcAtr > 0 && btcPrev3) {
        const btcMoveAtr = (btcLast.close - btcPrev3.close) / btcAtr;
        btcLedShock = btcMoveAtr <= -2.0;
      }
    }
  } else if (input.symbol === "BTCUSDT") {
    btcCorrelation60 = 1.0;
    btcLedShock = threeBarReturnAtr <= -2.0;
  }

  return {
    symbol: input.symbol,
    timeframe: input.timeframe,
    evaluationTimestamp: input.evaluationTimestamp,
    atrPct: Number(atrPct.toFixed(4)),
    rangeAtrRatio: Number(rangeAtrRatio.toFixed(4)),
    threeBarReturnAtr: Number(threeBarReturnAtr.toFixed(4)),
    btcCorrelation60,
    btcLedShock
  };
}

/**
 * Strictly causal chronological clustering: assigns each shock event to a cluster using only events
 * observed at or before that event's timestamp. Unrelated low-correlation events are NOT merged.
 */
export function assignCausalShockClusters(input: {
  events: CausalShockEventInput[];
  windowMs?: number;
  minCorrelationToMerge?: number;
  expiryMs?: number;
  cooldownMs?: number;
  thresholds?: ShockSeverityThresholds;
}): {
  eventToClusterId: Map<string, string>;
  clusters: CrashClusterRecord[];
} {
  const windowMs = input.windowMs ?? 4 * 3_600_000;
  const minCorr = input.minCorrelationToMerge ?? 0.45;
  const expiryMs = input.expiryMs ?? 24 * 3_600_000;
  const cooldownMs = input.cooldownMs ?? 6 * 3_600_000;

  const ordered = [...input.events].sort(
    (a, b) => a.evaluationTimestamp - b.evaluationTimestamp || a.symbol.localeCompare(b.symbol) || a.eventKey.localeCompare(b.eventKey)
  );

  type MutableCluster = {
    clusterId: string;
    firstTs: number;
    lastTs: number;
    direction: Direction;
    members: CausalShockEventInput[];
    symbols: Set<string>;
  };

  const activeClusters: MutableCluster[] = [];
  const eventToClusterId = new Map<string, string>();

  for (const ev of ordered) {
    // Only consider prior clusters within causal windowMs with matching direction & correlation/BTC link
    let matched: MutableCluster | null = null;
    for (let i = activeClusters.length - 1; i >= 0; i--) {
      const c = activeClusters[i]!;
      if (ev.evaluationTimestamp - c.lastTs > windowMs) continue;
      if (c.direction !== ev.direction) continue;
      const corrOk =
        ev.btcLedShock ||
        c.members.some((m) => m.btcLedShock) ||
        ev.btcCorrelation60 === null ||
        ev.btcCorrelation60 >= minCorr;
      if (!corrOk) continue;
      matched = c;
      break;
    }

    if (matched) {
      matched.members.push(ev);
      matched.symbols.add(ev.symbol);
      matched.lastTs = Math.max(matched.lastTs, ev.evaluationTimestamp);
      eventToClusterId.set(ev.eventKey, matched.clusterId);
    } else {
      const cid = `clu_${deterministicHexHash(
        `${CRASH_CLUSTER_VERSION}|${ev.direction}|${ev.evaluationTimestamp}|${ev.symbol}|${ev.eventKey}`
      ).slice(0, 20)}`;
      const created: MutableCluster = {
        clusterId: cid,
        firstTs: ev.evaluationTimestamp,
        lastTs: ev.evaluationTimestamp,
        direction: ev.direction,
        members: [ev],
        symbols: new Set([ev.symbol])
      };
      activeClusters.push(created);
      eventToClusterId.set(ev.eventKey, cid);
    }
  }

  const maxObservedTs = ordered.at(-1)?.evaluationTimestamp ?? 0;
  const clusters: CrashClusterRecord[] = activeClusters.map((c) => {
    const memberSymbols = [...c.symbols].sort();
    const memberEventKeys = c.members.map((m) => m.eventKey);
    const meanAtrPct = Number((c.members.reduce((s, m) => s + m.atrPct, 0) / c.members.length).toFixed(4));
    const corrs = c.members.map((m) => m.btcCorrelation60).filter((v): v is number => v !== null);
    const avgBtcCorrelation = corrs.length ? Number((corrs.reduce((a, b) => a + b, 0) / corrs.length).toFixed(4)) : null;
    const btcLed = c.members.some((m) => m.btcLedShock);
    const severity = classifyShockSeverity(memberSymbols.length, meanAtrPct, btcLed, input.thresholds);
    const elapsed = Math.max(0, maxObservedTs - c.lastTs);
    const state = transitionClusterState({
      memberCount: memberSymbols.length,
      elapsedSinceLastEventMs: elapsed,
      expiryMs,
      cooldownMs
    });
    const formationReason =
      memberSymbols.length === 1
        ? "ISOLATED_SHOCK_SINGLETON"
        : btcLed
          ? "BTC_LED_SYNCHRONOUS_SHOCK"
          : "CORRELATED_CROSS_SYMBOL_SHOCK";
    const featureSnapshotHash = deterministicHexHash(
      JSON.stringify({ clusterId: c.clusterId, memberSymbols, meanAtrPct, severity, formationReason })
    ).slice(0, 24);

    return {
      clusterId: c.clusterId,
      clusterVersion: CRASH_CLUSTER_VERSION,
      detectionTimestamp: c.firstTs,
      firstEventTimestamp: c.firstTs,
      lastEventTimestamp: c.lastTs,
      expiresAtTimestamp: c.lastTs + expiryMs,
      shockDirection: c.direction,
      severity,
      state,
      formationReason,
      btcLed,
      memberSymbols,
      memberEventKeys,
      maxConcurrentMembers: memberSymbols.length,
      avgBtcCorrelation,
      meanAtrPct,
      featureSnapshotHash
    };
  });

  return { eventToClusterId, clusters };
}
