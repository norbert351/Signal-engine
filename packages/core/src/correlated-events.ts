import { analyzePairRelationship, type CrossMarketRelationship } from "./cross-market.js";
import type { Candle, Direction } from "./index.js";
import type { CanonicalMarketEvent } from "./market-events.js";
import { deterministicHexHash } from "./news-intelligence.js";

export const CLUSTER_VERSION = "cluster-v1" as const;

export type MarketEventCluster = {
  clusterKey: string;
  clusterVersion: string;
  detectionTimestamp: number;
  windowMs: number;
  timeframe: string;
  dominantDirection: Direction | "MIXED";
  leadInstrument: string | null;
  memberEventKeys: string[];
  memberInstruments: string[];
  directionalAlignmentPct: number;
  avgBtcCorrelation: number | null;
  evidenceStrength: number;
  notes: string[];
};

export type HypotheticalExposureReport = {
  exposureScope: "HYPOTHETICAL_SIGNAL_EXPOSURE_ONLY";
  actualUserAccountExposureKnown: false;
  evaluationTimestamp: number;
  concurrentSignals: number;
  longCount: number;
  shortCount: number;
  symbolConcentration: Record<string, number>;
  directionalConcentrationPct: number;
  correlationConcentrationPct: number;
  marketWideConcentrationPct: number;
  potentialSimultaneousLossR: number;
  advisoryWarnings: string[];
};

export function clusterMarketEvents(input: {
  events: CanonicalMarketEvent[];
  evaluationTimestamp: number;
  windowMs?: number;
  candlesBySymbol?: Record<string, Candle[]>;
  btcSymbol?: string;
}): MarketEventCluster[] {
  const windowMs = input.windowMs ?? 3_600_000;
  const btcSymbol = input.btcSymbol ?? "BTCUSDT";
  const eligible = input.events
    .filter((e) => e.confirmationTimestamp <= input.evaluationTimestamp)
    .sort((a, b) => a.confirmationTimestamp - b.confirmationTimestamp);

  const clusters: MarketEventCluster[] = [];
  const used = new Set<string>();

  for (let i = 0; i < eligible.length; i++) {
    const anchor = eligible[i]!;
    if (used.has(anchor.eventKey)) continue;

    const members = eligible.filter(
      (e) =>
        !used.has(e.eventKey) &&
        e.timeframe === anchor.timeframe &&
        Math.abs(e.confirmationTimestamp - anchor.confirmationTimestamp) <= windowMs
    );

    const uniqueSymbols = [...new Set(members.map((m) => m.instrument))].sort();
    if (uniqueSymbols.length < 3) continue;

    for (const m of members) used.add(m.eventKey);
    const longs = members.filter((m) => m.direction === "LONG").length;
    const shorts = members.filter((m) => m.direction === "SHORT").length;
    const dominantDirection: Direction | "MIXED" =
      longs > shorts ? "LONG" : shorts > longs ? "SHORT" : "MIXED";
    const directionalAlignmentPct = Number(((Math.max(longs, shorts) / members.length) * 100).toFixed(2));

    let avgBtcCorrelation: number | null = null;
    if (input.candlesBySymbol && input.candlesBySymbol[btcSymbol]) {
      const btcCandles = input.candlesBySymbol[btcSymbol]!.filter((c) => c.closeTime <= input.evaluationTimestamp);
      const corrs: number[] = [];
      for (const sym of uniqueSymbols) {
        if (sym === btcSymbol) continue;
        const symCandles = (input.candlesBySymbol[sym] ?? []).filter((c) => c.closeTime <= input.evaluationTimestamp);
        if (symCandles.length >= 25 && btcCandles.length >= 25) {
          const rel = analyzePairRelationship({
            symbolA: btcSymbol,
            candlesA: btcCandles,
            symbolB: sym,
            candlesB: symCandles,
            timeframe: anchor.timeframe,
            windowBars: 60,
            minSampleSize: 20
          });
          if (rel.pearsonCorrelation !== null) corrs.push(rel.pearsonCorrelation);
        }
      }
      if (corrs.length > 0) {
        avgBtcCorrelation = Number((corrs.reduce((a, b) => a + b, 0) / corrs.length).toFixed(4));
      }
    }

    const memberEventKeys = members.map((m) => m.eventKey).sort();
    const clusterKey = `clu_${deterministicHexHash(`${anchor.timeframe}|${anchor.confirmationTimestamp}|${memberEventKeys.join(",")}|${CLUSTER_VERSION}`).slice(0, 24)}`;
    const leadInstrument = uniqueSymbols.includes(btcSymbol) ? btcSymbol : uniqueSymbols[0] ?? null;
    const evidenceStrength = Math.min(100, Math.round(uniqueSymbols.length * 8 + directionalAlignmentPct * 0.4));

    clusters.push({
      clusterKey,
      clusterVersion: CLUSTER_VERSION,
      detectionTimestamp: Math.max(...members.map((m) => m.confirmationTimestamp)),
      windowMs,
      timeframe: anchor.timeframe,
      dominantDirection,
      leadInstrument,
      memberEventKeys,
      memberInstruments: uniqueSymbols,
      directionalAlignmentPct,
      avgBtcCorrelation,
      evidenceStrength,
      notes: [
        `${uniqueSymbols.length} instruments triggered ${anchor.timeframe} events within ${Math.round(windowMs / 60_000)}m`,
        "Correlation/clustering is diagnostic only; actual user account exposure is unknown"
      ]
    });
  }

  return clusters;
}

export function computeAdvisoryExposure(input: {
  activeSignals: Array<{ symbol: string; direction: Direction }>;
  evaluationTimestamp: number;
  totalUniverseSymbols?: number;
  relationships?: CrossMarketRelationship[];
}): HypotheticalExposureReport {
  const n = input.activeSignals.length;
  const symbolConcentration: Record<string, number> = {};
  let longCount = 0;
  let shortCount = 0;
  for (const s of input.activeSignals) {
    symbolConcentration[s.symbol] = (symbolConcentration[s.symbol] ?? 0) + 1;
    if (s.direction === "LONG") longCount++;
    else shortCount++;
  }

  const directionalConcentrationPct = n > 0 ? Number(((Math.max(longCount, shortCount) / n) * 100).toFixed(2)) : 0;
  const uniqueSymbols = Object.keys(symbolConcentration).length;
  const totalUniverse = Math.max(uniqueSymbols, input.totalUniverseSymbols ?? 19);
  const marketWideConcentrationPct = Number(((uniqueSymbols / totalUniverse) * 100).toFixed(2));

  const highCorrPairs = (input.relationships ?? []).filter((r) => (r.pearsonCorrelation ?? 0) >= 0.7).length;
  const totalPairs = (input.relationships ?? []).length;
  const correlationConcentrationPct =
    totalPairs > 0 ? Number(((highCorrPairs / totalPairs) * 100).toFixed(2)) : n >= 3 ? directionalConcentrationPct : 0;

  const potentialSimultaneousLossR = Number(n.toFixed(2));
  const advisoryWarnings: string[] = [];
  if (n >= 5 && directionalConcentrationPct >= 75) {
    advisoryWarnings.push(`ADVISORY_HYPOTHETICAL_CLUSTER: ${n} concurrent signals with ${directionalConcentrationPct}% directional concentration`);
  }
  if (marketWideConcentrationPct >= 40) {
    advisoryWarnings.push(`ADVISORY_MARKET_WIDE_EXPOSURE: ${uniqueSymbols}/${totalUniverse} universe symbols simultaneously active`);
  }

  return {
    exposureScope: "HYPOTHETICAL_SIGNAL_EXPOSURE_ONLY",
    actualUserAccountExposureKnown: false,
    evaluationTimestamp: input.evaluationTimestamp,
    concurrentSignals: n,
    longCount,
    shortCount,
    symbolConcentration,
    directionalConcentrationPct,
    correlationConcentrationPct,
    marketWideConcentrationPct,
    potentialSimultaneousLossR,
    advisoryWarnings
  };
}
