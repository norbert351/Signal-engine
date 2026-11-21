import {
  checkEventConsumptionEligibility,
  type EventDeduplicationStore,
  type RejectionCode
} from "./event-deduplication.js";
import { validateSignalLevels, type Candle, type Direction, type SignalCandidate } from "./index.js";
import { buildMarketIntelligenceSnapshot, evaluateSignalWithIntelligence, type MarketIntelligenceSnapshot } from "./market-intelligence-snapshot.js";
import {
  createCanonicalEvent,
  detectCanonicalMarketEvents,
  type CanonicalMarketEvent
} from "./market-events.js";
import { deterministicHexHash } from "./news-intelligence.js";
import { evaluateReentryPolicy, type PriorSignalRecord } from "./reentry-policy.js";
import { assessSignalRisk } from "./risk.js";
import { evaluateStrategy, resolveStrategyConfig, type StrategyConfig, type StrategyResult } from "./strategies.js";
import { StrategyEvaluationRegistry, type StrategyRegistryEntry } from "./strategy-registry.js";
import type { KnowledgeSignalContext, TradingKnowledgeService } from "./trading-knowledge.js";

export const SIGNAL_IDENTITY_VERSION = "sig-id-v1" as const;

export function computeSignalIdentity(input: {
  eventKey: string;
  strategyId: string;
  strategyVersion: number;
  direction: Direction;
  setupConfigHash: string;
  instrument: string;
  timeframe: string;
}): string {
  const canonical = [
    input.eventKey,
    input.strategyId,
    `v${input.strategyVersion}`,
    input.direction,
    input.setupConfigHash,
    input.instrument.toUpperCase(),
    input.timeframe,
    SIGNAL_IDENTITY_VERSION
  ].join("|");
  return `sig_${deterministicHexHash(canonical).slice(0, 32)}`;
}

export type RejectedSetupRecord = {
  rejectionKey: string;
  eventKey: string | null;
  strategyId: string;
  strategyVersion: number;
  instrument: string;
  timeframe: string;
  direction: Direction | null;
  rejectionCode: RejectionCode;
  reason: string;
  evaluatedAt: number;
  stage:
    | "MARKET_OBSERVATION"
    | "EVENT_DETECTION"
    | "SETUP_DETECTION"
    | "DEDUPLICATION"
    | "REENTRY_POLICY"
    | "QUANTITATIVE_VALIDATION"
    | "INTELLIGENCE_VALIDATION"
    | "RISK_VALIDATION"
    | "ELIGIBILITY";
};

export type EvaluatedSignalPipelineResult = {
  status: "ELIGIBLE" | "SHADOW_CANDIDATE" | "REJECTED" | "NO_SETUP";
  signalKey: string | null;
  canonicalEvent: CanonicalMarketEvent | null;
  strategyResult: StrategyResult | null;
  candidate: SignalCandidate | null;
  snapshot: MarketIntelligenceSnapshot | null;
  knowledgeContext?: KnowledgeSignalContext | null;
  rejection: RejectedSetupRecord | null;
  advisoryWarnings: string[];
};

function selectQualifyingEventForStrategy(
  strategyId: string,
  result: StrategyResult,
  events: CanonicalMarketEvent[],
  symbol: string,
  provider: string,
  timeframe: string
): CanonicalMarketEvent {
  if (strategyId === "market-structure-continuation") {
    const bos = events
      .filter((e) => e.eventType === "BREAK_OF_STRUCTURE" && e.direction === result.direction)
      .at(-1);
    if (bos) return bos;
  } else if (strategyId === "trend-reversal-momentum") {
    const choch = events
      .filter((e) => e.eventType === "CHANGE_OF_CHARACTER" && e.direction === result.direction)
      .at(-1);
    if (choch) return choch;
  } else if (strategyId === "range-breakout-retest") {
    const rb = events.filter((e) => e.eventType === "RANGE_BREAKOUT" && e.direction === result.direction).at(-1);
    if (rb) return rb;
  } else if (strategyId === "support-resistance-rejection") {
    const srType = result.direction === "LONG" ? "SUPPORT_REJECTION" : "RESISTANCE_REJECTION";
    const sr = events.filter((e) => e.eventType === srType && e.direction === result.direction).at(-1);
    if (sr) return sr;
  } else if (strategyId === "volatility-expansion-breakout") {
    const ve = events.filter((e) => e.eventType === "VOLATILITY_EXPANSION" && e.direction === result.direction).at(-1);
    if (ve) return ve;
  } else if (strategyId === "ema-trend-pullback") {
    const tt = events.filter((e) => e.eventType === "TREND_TRANSITION" && e.direction === result.direction).at(-1);
    if (tt) return tt;
  }

  // Fallback canonical event anchored to the strategy's structural evidence (never raw scan timestamp alone if breakPrice exists)
  const level =
    typeof result.candidate.evidence?.breakPrice === "number"
      ? result.candidate.evidence.breakPrice
      : typeof result.candidate.evidence?.level === "number"
        ? result.candidate.evidence.level
        : result.candidate.entry;
  return createCanonicalEvent({
    instrument: symbol,
    provider,
    eventType: strategyId === "market-structure-continuation" ? "BREAK_OF_STRUCTURE" : "TREND_TRANSITION",
    direction: result.direction,
    timeframe,
    originTimestamp: result.triggerCloseTime,
    confirmationTimestamp: result.triggerCloseTime,
    referencePrice: result.candidate.entry,
    structuralLevel: level,
    metadata: { synthesizedFromStrategy: strategyId }
  });
}

export function evaluateStrategyWithIntegrity(input: {
  symbol: string;
  provider: string;
  market: "crypto_perpetual" | "forex";
  timeframe: string;
  confirmationTimeframe: string;
  entryCandles: Candle[];
  trendCandles: Candle[];
  higherTimeframeCandles?: Partial<Record<"1d" | "4h" | "1h" | "15m", Candle[]>>;
  btcCandles?: Candle[];
  knowledgeService?: TradingKnowledgeService;
  strategyId: string;
  strategyConfig?: Partial<StrategyConfig>;
  registry?: StrategyEvaluationRegistry;
  registryEntry?: StrategyRegistryEntry;
  dedupeStore: EventDeduplicationStore;
  priorSignals?: PriorSignalRecord[];
  allowShadowWhenDisabled?: boolean;
  instrumentAvailable?: boolean;
  dataQualityState?: string;
}): EvaluatedSignalPipelineResult {
  const registry = input.registry ?? new StrategyEvaluationRegistry();
  const entryMeta = input.registryEntry ?? registry.get(input.strategyId);
  const evalTs = input.entryCandles.at(-1)?.closeTime ?? Date.now();

  const reject = (
    stage: RejectedSetupRecord["stage"],
    rejectionCode: RejectionCode,
    reason: string,
    event: CanonicalMarketEvent | null = null,
    direction: Direction | null = null
  ): EvaluatedSignalPipelineResult => ({
    status: "REJECTED",
    signalKey: null,
    canonicalEvent: event,
    strategyResult: null,
    candidate: null,
    snapshot: null,
    advisoryWarnings: [],
    rejection: {
      rejectionKey: `rej_${deterministicHexHash(`${input.symbol}:${input.timeframe}:${input.strategyId}:${event?.eventKey ?? evalTs}:${rejectionCode}`).slice(0, 24)}`,
      eventKey: event?.eventKey ?? null,
      strategyId: input.strategyId,
      strategyVersion: entryMeta?.strategyVersion ?? 1,
      instrument: input.symbol,
      timeframe: input.timeframe,
      direction,
      rejectionCode,
      reason,
      evaluatedAt: evalTs,
      stage
    }
  });

  // Stage 1: Market Observation & Data Quality
  if (input.dataQualityState && ["STALE", "INVALID", "UNAVAILABLE"].includes(input.dataQualityState)) {
    return reject("MARKET_OBSERVATION", "STALE_DATA", `Data quality is ${input.dataQualityState}`);
  }
  const closedEntry = input.entryCandles.filter((c) => c.complete).sort((a, b) => a.closeTime - b.closeTime);
  const closedTrend = input.trendCandles.filter((c) => c.complete && c.closeTime <= evalTs).sort((a, b) => a.closeTime - b.closeTime);
  if (closedEntry.length < 60 || closedTrend.length < 52) {
    return reject("MARKET_OBSERVATION", "INSUFFICIENT_DATA", "Insufficient closed candles for causal evaluation");
  }

  // Stage 2 & 3: Canonical Event Detection & Registration
  const detectedEvents = detectCanonicalMarketEvents({
    symbol: input.symbol,
    provider: input.provider,
    timeframe: input.timeframe,
    candles: closedEntry,
    trendCandles: closedTrend,
    evaluationTimestamp: evalTs
  });
  for (const ev of detectedEvents) {
    input.dedupeStore.registerEvent(ev);
  }

  // Stage 4: Setup Detection / Strategy Evaluation
  try {
    resolveStrategyConfig(input.strategyConfig ?? {});
  } catch (err) {
    return reject("SETUP_DETECTION", "QUANTITATIVE_VALIDATION_FAILED", err instanceof Error ? err.message : "Invalid strategy config");
  }

  const strategyResult = evaluateStrategy(
    input.strategyId,
    {
      symbol: input.symbol,
      timeframe: input.timeframe,
      entryCandles: closedEntry,
      trendCandles: closedTrend
    },
    input.strategyConfig
  );

  if (!strategyResult) {
    return {
      status: "NO_SETUP",
      signalKey: null,
      canonicalEvent: null,
      strategyResult: null,
      candidate: null,
      snapshot: null,
      rejection: null,
      advisoryWarnings: []
    };
  }

  const qualifying = selectQualifyingEventForStrategy(
    input.strategyId,
    strategyResult,
    detectedEvents,
    input.symbol,
    input.provider,
    input.timeframe
  );
  const { event: registeredEvent } = input.dedupeStore.registerEvent(qualifying);

  // Stage 5a: Event Deduplication & Consumption Check
  const eligibility = checkEventConsumptionEligibility({
    event: registeredEvent,
    strategyKey: input.strategyId,
    evaluationTimestamp: evalTs,
    store: input.dedupeStore,
    allowMultipleSignalsPerEvent: entryMeta?.reentryPolicy.allowSameEvent ?? false
  });
  if (!eligibility.allowed) {
    return reject(
      "DEDUPLICATION",
      eligibility.reasonCode ?? "DUPLICATE_EVENT",
      eligibility.reason ?? "Event already consumed",
      registeredEvent,
      strategyResult.direction
    );
  }

  // Stage 5b: Re-entry Policy
  const reentry = evaluateReentryPolicy({
    event: registeredEvent,
    strategyKey: input.strategyId,
    direction: strategyResult.direction,
    evaluationTimestamp: evalTs,
    priorSignals: input.priorSignals ?? [],
    ...(entryMeta?.reentryPolicy ? { policy: entryMeta.reentryPolicy } : {})
  });
  if (!reentry.allowed) {
    return reject(
      "REENTRY_POLICY",
      reentry.reasonCode ?? "REENTRY_COOLDOWN_ACTIVE",
      reentry.details,
      registeredEvent,
      strategyResult.direction
    );
  }

  // Stage 6: Quantitative Level Validation
  const levelCheck = validateSignalLevels(
    strategyResult.direction,
    strategyResult.candidate.entry,
    strategyResult.candidate.stopLoss,
    strategyResult.candidate.targets,
    entryMeta?.riskConstraints.minimumRewardRisk ?? 2
  );
  if (!levelCheck.valid) {
    return reject(
      "QUANTITATIVE_VALIDATION",
      "QUANTITATIVE_VALIDATION_FAILED",
      levelCheck.reasons.join("; "),
      registeredEvent,
      strategyResult.direction
    );
  }

  // Stage 7: Intelligence & Causal MTF Validation
  const snapshot = buildMarketIntelligenceSnapshot({
    symbol: input.symbol,
    market: input.market,
    provider: input.provider,
    snapshotTimestamp: evalTs,
    primaryTimeframe: input.timeframe as "1d" | "4h" | "1h" | "15m" | "5m" | "1m",
    ...(input.btcCandles ? { btcCandles: input.btcCandles } : {}),
    candlesByTimeframe: {
      ...(input.higherTimeframeCandles ?? {}),
      [input.timeframe]: closedEntry,
      [input.confirmationTimeframe]: closedTrend
    }
  });
  if (snapshot.intelligenceState === "INVALID" || snapshot.intelligenceState === "STALE") {
    return reject(
      "INTELLIGENCE_VALIDATION",
      "INTELLIGENCE_INSUFFICIENT_DATA",
      `Intelligence state is ${snapshot.intelligenceState}`,
      registeredEvent,
      strategyResult.direction
    );
  }

  // Stage 8: Risk Validation
  const riskCheck = assessSignalRisk({
    direction: strategyResult.direction,
    entry: strategyResult.candidate.entry,
    stopLoss: strategyResult.candidate.stopLoss,
    targets: strategyResult.candidate.targets,
    policy: entryMeta?.riskConstraints ?? { minimumRewardRisk: 2, maximumStopDistancePct: 5, maxTargets: 2 },
    dataQualityState: snapshot.overallDataQualityState
  });
  if (!riskCheck.valid) {
    return reject(
      "RISK_VALIDATION",
      "RISK_VALIDATION_FAILED",
      riskCheck.reasons.join("; "),
      registeredEvent,
      strategyResult.direction
    );
  }

  // Stage 9: Strategy Enabled/Approved & Signal Identity
  const intelEval = evaluateSignalWithIntelligence({
    snapshot,
    strategyKey: input.strategyId,
    strategyVersion: entryMeta?.strategyVersion ?? strategyResult.strategyVersion,
    direction: strategyResult.direction,
    entry: strategyResult.candidate.entry,
    stopLoss: strategyResult.candidate.stopLoss,
    targets: strategyResult.candidate.targets,
    quantitativeValid: true,
    strategyEnabled: entryMeta?.enabled ?? false,
    strategyApproved: entryMeta?.approved ?? false,
    instrumentAvailable: input.instrumentAvailable ?? true
  });

  const signalKey = computeSignalIdentity({
    eventKey: registeredEvent.eventKey,
    strategyId: input.strategyId,
    strategyVersion: entryMeta?.strategyVersion ?? strategyResult.strategyVersion,
    direction: strategyResult.direction,
    setupConfigHash: entryMeta?.configHash ?? "default",
    instrument: input.symbol,
    timeframe: input.timeframe
  });

  const strategyBlocked = !entryMeta?.enabled || !entryMeta?.approved;
  if (strategyBlocked && !input.allowShadowWhenDisabled) {
    return reject(
      "ELIGIBILITY",
      !entryMeta?.enabled ? "STRATEGY_DISABLED" : "STRATEGY_UNAPPROVED",
      "Strategy is disabled and unapproved",
      registeredEvent,
      strategyResult.direction
    );
  }

  // Consume event for this strategy so repeated scans cannot re-trigger
  input.dedupeStore.recordStrategyConsumption(registeredEvent.eventKey, input.strategyId, signalKey, evalTs);

  const knowledgeContext = input.knowledgeService
    ? input.knowledgeService.assessTechnicalSignal({
        symbol: input.symbol,
        market: input.market,
        timeframe: input.timeframe,
        strategyKey: input.strategyId,
        strategyVersion: entryMeta?.strategyVersion ?? strategyResult.strategyVersion,
        direction: strategyResult.direction,
        entry: strategyResult.candidate.entry,
        stopLoss: strategyResult.candidate.stopLoss,
        targets: strategyResult.candidate.targets,
        rewardRisk: levelCheck.rewardRisk[0] ?? 0,
        qualityScore: 0,
        quantitativeValid: true,
        publishedAtMs: evalTs
      })
    : null;

  return {
    status: intelEval.eligible ? "ELIGIBLE" : "SHADOW_CANDIDATE",
    signalKey,
    canonicalEvent: registeredEvent,
    strategyResult,
    candidate: strategyResult.candidate,
    snapshot,
    knowledgeContext,
    rejection: null,
    advisoryWarnings: [...intelEval.advisoryWarnings, ...riskCheck.volatilityWarnings, ...riskCheck.liquidityWarnings]
  };
}
