import type { Candle, Direction } from "./index.js";
import { analyzeMarketStructure, type MarketStructure } from "./indicators.js";
import {
  analyzeLiquidity,
  detectCandlestickPatterns,
  detectSupplyDemandZones,
  type CandlestickPatternEvent,
  type LiquidityLevel,
  type LiquiditySweepEvent,
  type SupplyDemandZone
} from "./market-structure.js";
import { analyzeMultiTimeframe, type MultiTimeframeAssessment, type TimeframeRole } from "./multi-timeframe.js";
import {
  analyzePairRelationship,
  assessAdvisoryExposure,
  type AdvisoryExposureWarning,
  type CrossMarketRelationship
} from "./cross-market.js";
import type { MarketResearchAiResult } from "./deepseek-research.js";
import { deterministicHexHash } from "./news-intelligence.js";
import { detectMarketRegimeV2, type MarketRegimeSnapshotV2 } from "./regime-engine-v2.js";
import type { KnowledgeSignalContext } from "./trading-knowledge.js";

export type IntelligenceState = "COMPLETE" | "PARTIAL" | "STALE" | "INVALID" | "INSUFFICIENT_DATA";
export type AiAvailabilityState = "AI_READY" | "AI_PENDING" | "AI_UNAVAILABLE";

export type MarketIntelligenceSnapshot = {
  snapshotId: string;
  symbol: string;
  market: "crypto_perpetual" | "forex";
  provider: string;
  snapshotTimestamp: number;
  overallDataQualityState: string;
  intelligenceState: IntelligenceState;
  aiStatus: AiAvailabilityState;
  multiTimeframe: MultiTimeframeAssessment;
  primaryTimeframe: TimeframeRole;
  primaryStructure: MarketStructure;
  regimeV2?: MarketRegimeSnapshotV2;
  liquidity: { levels: LiquidityLevel[]; sweeps: LiquiditySweepEvent[] };
  supplyDemandZones: SupplyDemandZone[];
  candlestickPatterns: CandlestickPatternEvent[];
  crossMarket: CrossMarketRelationship[];
  advisoryExposureWarnings: AdvisoryExposureWarning[];
  eventContext: {
    nearbyHighImpactEvents: number;
    eventRiskLevel: "low" | "moderate" | "elevated" | "extreme";
    notes: string[];
  };
  aiAnalysis?: MarketResearchAiResult;
  calculationVersions: {
    snapshot: "intel-snap-v1";
    regime: "regime-v1";
    mtf: "mtf-v1";
    crossMarket: "xmk-v1";
    evidence: "evidence-7d-v1";
  };
};

export function buildMarketIntelligenceSnapshot(input: {
  symbol: string;
  market: "crypto_perpetual" | "forex";
  provider: string;
  snapshotTimestamp: number;
  primaryTimeframe?: TimeframeRole;
  candlesByTimeframe: Partial<Record<TimeframeRole, Candle[]>>;
  dataQualityByTimeframe?: Partial<Record<TimeframeRole, string>>;
  btcCandles?: Candle[];
  crossMarket?: CrossMarketRelationship[];
  advisoryExposureWarnings?: AdvisoryExposureWarning[];
  eventContext?: MarketIntelligenceSnapshot["eventContext"];
  aiAnalysis?: MarketResearchAiResult;
  aiPending?: boolean;
}): MarketIntelligenceSnapshot {
  const primaryTimeframe = input.primaryTimeframe ?? "1h";
  const mtf = analyzeMultiTimeframe({
    symbol: input.symbol,
    snapshotTimestamp: input.snapshotTimestamp,
    candlesByTimeframe: input.candlesByTimeframe,
    ...(input.dataQualityByTimeframe ? { dataQualityByTimeframe: input.dataQualityByTimeframe } : {})
  });

  const primaryCandles = (input.candlesByTimeframe[primaryTimeframe] ?? [])
    .filter((c) => c.complete && c.closeTime <= input.snapshotTimestamp)
    .sort((a, b) => a.closeTime - b.closeTime);

  const primaryStructure = analyzeMarketStructure(primaryCandles, 2, 2);
  const dqPrimary = input.dataQualityByTimeframe?.[primaryTimeframe];
  const regimeV2 =
    primaryCandles.length >= 60
      ? detectMarketRegimeV2({
          instrument: input.symbol,
          timeframe: primaryTimeframe,
          candles: primaryCandles,
          evaluationTimestamp: input.snapshotTimestamp,
          ...(dqPrimary ? { dataQualityState: dqPrimary } : {})
        })
      : undefined;
  const liquidity = analyzeLiquidity(primaryCandles, 2, 2, 0.002, 30);
  const supplyDemandZones = detectSupplyDemandZones(primaryCandles, 120, 14);
  const candlestickPatterns = detectCandlestickPatterns(primaryCandles, 14, 15);

  let crossMarket = input.crossMarket ?? [];
  if (crossMarket.length === 0 && input.btcCandles && input.btcCandles.length >= 25 && input.symbol !== "BTCUSDT") {
    const causalBtc = input.btcCandles.filter((c) => c.complete && c.closeTime <= input.snapshotTimestamp);
    if (causalBtc.length >= 25 && primaryCandles.length >= 25) {
      crossMarket = [
        analyzePairRelationship({
          symbolA: input.symbol,
          candlesA: primaryCandles,
          symbolB: "BTCUSDT",
          candlesB: causalBtc,
          timeframe: primaryTimeframe,
          windowBars: 60,
          minSampleSize: 20
        })
      ];
    }
  }

  const dqValues = Object.values(mtf.dataFreshness);
  let overallDataQualityState = "HEALTHY";
  if (dqValues.includes("UNAVAILABLE")) overallDataQualityState = "UNAVAILABLE";
  else if (dqValues.includes("INVALID")) overallDataQualityState = "INVALID";
  else if (dqValues.includes("STALE")) overallDataQualityState = "STALE";
  else if (dqValues.includes("INCOMPLETE")) overallDataQualityState = "INCOMPLETE";
  else if (dqValues.includes("DELAYED")) overallDataQualityState = "DELAYED";

  let intelligenceState: IntelligenceState = "COMPLETE";
  if (overallDataQualityState === "INVALID") intelligenceState = "INVALID";
  else if (overallDataQualityState === "STALE") intelligenceState = "STALE";
  else if (overallDataQualityState === "UNAVAILABLE" || mtf.structuralAlignment === "INSUFFICIENT_EVIDENCE") {
    intelligenceState = "INSUFFICIENT_DATA";
  } else if (overallDataQualityState === "INCOMPLETE" || overallDataQualityState === "DELAYED") {
    intelligenceState = "PARTIAL";
  }

  const aiStatus: AiAvailabilityState = input.aiAnalysis
    ? input.aiAnalysis.usedFallback
      ? "AI_UNAVAILABLE"
      : "AI_READY"
    : input.aiPending
      ? "AI_PENDING"
      : "AI_UNAVAILABLE";

  const snapshotId = `mis_${deterministicHexHash(
    `${input.symbol}:${input.provider}:${input.snapshotTimestamp}:intel-snap-v1`
  ).slice(0, 24)}`;

  return {
    snapshotId,
    symbol: input.symbol,
    market: input.market,
    provider: input.provider,
    snapshotTimestamp: input.snapshotTimestamp,
    overallDataQualityState,
    intelligenceState,
    aiStatus,
    multiTimeframe: mtf,
    primaryTimeframe,
    primaryStructure,
    ...(regimeV2 ? { regimeV2 } : {}),
    liquidity,
    supplyDemandZones,
    candlestickPatterns,
    crossMarket,
    advisoryExposureWarnings: input.advisoryExposureWarnings ?? [],
    eventContext: input.eventContext ?? { nearbyHighImpactEvents: 0, eventRiskLevel: "low", notes: [] },
    ...(input.aiAnalysis ? { aiAnalysis: input.aiAnalysis } : {}),
    calculationVersions: {
      snapshot: "intel-snap-v1",
      regime: "regime-v1",
      mtf: "mtf-v1",
      crossMarket: "xmk-v1",
      evidence: "evidence-7d-v1"
    }
  };
}

export type SignalIntelligenceEvaluation = {
  eligible: boolean;
  hardBlockers: string[];
  advisoryWarnings: string[];
  snapshotId: string;
  preservedLevels: {
    direction: Direction;
    entry: number;
    stopLoss: number;
    targets: number[];
  };
  explanation: {
    strategyKey: string;
    strategyVersion: number;
    symbol: string;
    timeframe: string;
    primaryRegime: string;
    higherTimeframeBias: string;
    structuralAlignment: string;
    dataQualityState: string;
    calculatedAtMs: number;
  };
};

export function evaluateSignalWithIntelligence(input: {
  snapshot: MarketIntelligenceSnapshot;
  strategyKey: string;
  strategyVersion: number;
  direction: Direction;
  entry: number;
  stopLoss: number;
  targets: number[];
  quantitativeValid: boolean;
  strategyEnabled: boolean;
  strategyApproved: boolean;
  instrumentAvailable: boolean;
  hypotheticalPeerSignals?: Array<{ symbol: string; market: "crypto_perpetual" | "forex"; direction: Direction }>;
}): SignalIntelligenceEvaluation {
  const hardBlockers: string[] = [];
  const advisoryWarnings: string[] = [];
  const { snapshot } = input;

  if (!input.instrumentAvailable) hardBlockers.push("instrument_unavailable");
  if (!input.strategyEnabled) hardBlockers.push("strategy_disabled");
  if (!input.strategyApproved) hardBlockers.push("strategy_unapproved");
  if (!input.quantitativeValid) hardBlockers.push("quantitative_validation_failed");
  if (["STALE", "INVALID", "UNAVAILABLE"].includes(snapshot.overallDataQualityState)) {
    hardBlockers.push(`data_quality_${snapshot.overallDataQualityState.toLowerCase()}`);
  }
  if (["STALE", "INVALID", "INSUFFICIENT_DATA"].includes(snapshot.intelligenceState)) {
    hardBlockers.push(`intelligence_${snapshot.intelligenceState.toLowerCase()}`);
  }

  // Advisory warnings never auto-block an otherwise valid deterministic strategy signal
  const dirBias = input.direction === "LONG" ? "BULLISH" : "BEARISH";
  if (
    snapshot.multiTimeframe.higherTimeframeBias !== "NEUTRAL" &&
    snapshot.multiTimeframe.higherTimeframeBias !== dirBias
  ) {
    advisoryWarnings.push(
      `Signal direction (${input.direction}) conflicts with HTF bias (${snapshot.multiTimeframe.higherTimeframeBias})`
    );
  }
  if (
    snapshot.multiTimeframe.structuralAlignment === "CONFLICTING_STRUCTURE" ||
    snapshot.multiTimeframe.structuralAlignment === "COUNTERTREND_MOVEMENT"
  ) {
    advisoryWarnings.push(`MTF alignment is ${snapshot.multiTimeframe.structuralAlignment}`);
  }
  if (snapshot.eventContext.eventRiskLevel === "elevated" || snapshot.eventContext.eventRiskLevel === "extreme") {
    advisoryWarnings.push(`Event risk is ${snapshot.eventContext.eventRiskLevel}`);
  }
  if (
    (input.direction === "SHORT" && snapshot.primaryStructure.trend === "up") ||
    (input.direction === "LONG" && snapshot.primaryStructure.trend === "down")
  ) {
    advisoryWarnings.push(
      `Primary structure trend (${snapshot.primaryStructure.trend}) opposes ${input.direction} signal`
    );
  }
  const recentChochConflict = snapshot.primaryStructure.events
    .slice(-3)
    .some(
      (e) =>
        (input.direction === "SHORT" && e.type === "CHOCH_UP") ||
        (input.direction === "LONG" && e.type === "CHOCH_DOWN")
    );
  if (recentChochConflict) {
    advisoryWarnings.push(`Recent opposing CHoCH detected against ${input.direction} signal`);
  }
  const opposingSweep = snapshot.liquidity.sweeps.some(
    (sw) =>
      sw.outcome === "REJECTION" &&
      ((input.direction === "SHORT" && sw.side === "sellside") ||
        (input.direction === "LONG" && sw.side === "buyside"))
  );
  if (opposingSweep) {
    advisoryWarnings.push(`Opposing liquidity rejection sweep detected against ${input.direction} signal`);
  }
  if (snapshot.regimeV2?.volatilityState === "EXTREME") {
    advisoryWarnings.push(`Regime v2 volatility state is EXTREME`);
  }
  if (input.hypotheticalPeerSignals && input.hypotheticalPeerSignals.length > 0) {
    const expWarnings = assessAdvisoryExposure([
      ...input.hypotheticalPeerSignals,
      { symbol: snapshot.symbol, market: snapshot.market, direction: input.direction }
    ]);
    for (const w of expWarnings) advisoryWarnings.push(w.message);
  }

  return {
    eligible: hardBlockers.length === 0,
    hardBlockers,
    advisoryWarnings,
    snapshotId: snapshot.snapshotId,
    preservedLevels: {
      direction: input.direction,
      entry: input.entry,
      stopLoss: input.stopLoss,
      targets: [...input.targets]
    },
    explanation: {
      strategyKey: input.strategyKey,
      strategyVersion: input.strategyVersion,
      symbol: snapshot.symbol,
      timeframe: snapshot.primaryTimeframe,
      primaryRegime: snapshot.multiTimeframe.primaryTimeframeRegime,
      higherTimeframeBias: snapshot.multiTimeframe.higherTimeframeBias,
      structuralAlignment: snapshot.multiTimeframe.structuralAlignment,
      dataQualityState: snapshot.overallDataQualityState,
      calculatedAtMs: snapshot.snapshotTimestamp
    }
  };
}
