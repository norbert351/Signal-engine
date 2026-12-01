import {
  assessSignalRisk,
  buildMarketIntelligenceSnapshot,
  buildShadowPeriodReport,
  clusterMarketEvents,
  computeInitialRisk,
  computePositionSizing,
  CORE_STRATEGY_REGISTRY,
  detectCanonicalMarketEvents,
  detectSetups,
  evaluateShadowLifecycle,
  evaluateSignalWithIntelligence,
  evaluateStrategy,
  evaluateStrategyWithIntegrity,
  InMemoryEventDeduplicationStore,
  normalizeEventPrice,
  resolveStrategyConfig,
  scoreOpportunity,
  SHADOW_CALCULATION_VERSION,
  StrategyEvaluationRegistry,
  TradingKnowledgeService,
  type Candle,
  type CanonicalMarketEvent,
  type Direction,
  type KnowledgePack,
  type PriorSignalRecord,
  type ShadowAccountingInput,
  type ShadowOutcomeStatus,
  type StrategyConfig
} from "@signal-engine/core";
import {
  getShadowCheckpoint,
  getShadowEvaluationSummary,
  listOpenShadowEvaluations,
  listShadowSignalEvaluations,
  listStrategySignalsDb,
  loadKnowledgePackFromDb,
  persistMarketEventClusterDb,
  persistMarketIntelligenceSnapshot,
  persistShadowReport,
  persistShadowSignalEvaluation,
  persistShadowTransitions,
  persistStrategyRejectionDb,
  persistStrategySignalDb,
  recordShadowJobFinish,
  recordShadowJobStart,
  syncStrategyEvaluationRegistryDb,
  updateShadowOutcome,
  upsertCanonicalMarketEvent,
  upsertShadowCheckpoint
} from "@signal-engine/database";
import { findEnabledStrategies, findInstrument, publishSignal, readRecentCandles } from "@signal-engine/database/scanner-repository";
import { openSignalConflicts } from "@signal-engine/database/system-repository";
import { formatSignalMessage } from "./format.js";
import { resolveRuntimeCryptoSymbols } from "./symbol-sync.js";

type CandleRow = { openTime: Date; closeTime: Date; open: string; high: string; low: string; close: string; volume: string | null; isComplete: boolean };
const toCore = (rows: CandleRow[]): Candle[] =>
  rows.map((row) => ({
    openTime: row.openTime.getTime(),
    closeTime: row.closeTime.getTime(),
    open: Number(row.open),
    high: Number(row.high),
    low: Number(row.low),
    close: Number(row.close),
    ...(row.volume === null ? {} : { volume: Number(row.volume) }),
    complete: row.isComplete
  }));

const scanPlans = [
  { timeframe: "1m", confirmationTimeframe: "5m", style: "scalping", maxEntryAgeMs: 3 * 60_000, maxTrendAgeMs: 15 * 60_000, expiryMs: 15 * 60_000 },
  { timeframe: "5m", confirmationTimeframe: "15m", style: "scalping", maxEntryAgeMs: 15 * 60_000, maxTrendAgeMs: 45 * 60_000, expiryMs: 30 * 60_000 },
  { timeframe: "15m", confirmationTimeframe: "1h", style: "intraday", maxEntryAgeMs: 45 * 60_000, maxTrendAgeMs: 3 * 60 * 60_000, expiryMs: 3 * 60 * 60_000 },
  { timeframe: "1h", confirmationTimeframe: "4h", style: "intraday", maxEntryAgeMs: 3 * 60 * 60_000, maxTrendAgeMs: 12 * 60 * 60_000, expiryMs: 12 * 60 * 60_000 },
  { timeframe: "4h", confirmationTimeframe: "1d", style: "swing", maxEntryAgeMs: 12 * 60 * 60_000, maxTrendAgeMs: 36 * 60 * 60_000, expiryMs: 48 * 60 * 60_000 },
  { timeframe: "1d", confirmationTimeframe: "1d", style: "swing", maxEntryAgeMs: 48 * 60 * 60_000, maxTrendAgeMs: 48 * 60 * 60_000, expiryMs: 7 * 24 * 60 * 60_000 }
] as const;

const crypto = resolveRuntimeCryptoSymbols();
const forex = (process.env.FOREX_SYMBOLS ?? "EUR_USD,GBP_USD,USD_JPY,EUR_JPY,XAU_USD")
  .split(",").map((value) => value.trim()).filter(Boolean);
const forexSet = new Set(forex);
const symbols = [...crypto, ...forex];

export async function processScan() {
  const strategies = await findEnabledStrategies();
  if (!strategies.length) return { instruments: symbols.length, evaluated: 0, published: 0, reason: "no_enabled_strategies" };

  let evaluated = 0;
  let published = 0;
  let skippedStale = 0;
  let missingInstruments = 0;
  let rejected = 0;
  let unavailable = 0;
  let conflicts = 0;

  for (const symbol of symbols) {
    if (symbol.toUpperCase() === "TONUSDT") { unavailable++; continue; }
    const provider = forexSet.has(symbol) ? "twelve_data" : "binance_usdm";
    const instrument = await findInstrument(provider, symbol);
    if (!instrument) { missingInstruments++; continue; }
    if (!instrument.enabled || !instrument.available) { unavailable++; continue; }

    for (const plan of scanPlans) {
      const [entryRows, trendRows] = await Promise.all([
        readRecentCandles(instrument.id, plan.timeframe, 350),
        readRecentCandles(instrument.id, plan.confirmationTimeframe, 350)
      ]);
      const entry = toCore(entryRows);
      const trend = toCore(trendRows);
      if (entry.length < 60 || trend.length < 60) { skippedStale++; continue; }
      const latestEntry = entry[entry.length - 1]!;
      const latestTrend = trend[trend.length - 1]!;
      const now = Date.now();
      if (!latestEntry.complete || !latestTrend.complete || now - latestEntry.closeTime > plan.maxEntryAgeMs || now - latestTrend.closeTime > plan.maxTrendAgeMs) {
        skippedStale++;
        continue;
      }

      for (const strategy of strategies) {
        const parameters = (strategy.parameters ?? {}) as Partial<StrategyConfig>;
        let config: StrategyConfig;
        try { config = resolveStrategyConfig(parameters); } catch { rejected++; continue; }
        const result = evaluateStrategy(strategy.key, { symbol, timeframe: plan.timeframe, entryCandles: entry, trendCandles: trend }, parameters);
        if (!result) continue;
        evaluated++;

        const marketType: "crypto_perpetual" | "forex" = instrument.market === "forex" ? "forex" : "crypto_perpetual";
        const risk = (strategy.riskConfig ?? {}) as { minimumRewardRisk?: number; maximumStopDistancePct?: number; maxTargets?: number };
        const policy = assessSignalRisk({
          direction: result.direction,
          entry: result.candidate.entry,
          stopLoss: result.candidate.stopLoss,
          targets: result.candidate.targets,
          timeframe: plan.timeframe,
          market: marketType,
          policy: {
            minimumRewardRisk: risk.minimumRewardRisk ?? config.minRewardRisk,
            maximumStopDistancePct: risk.maximumStopDistancePct ?? 5,
            maxTargets: risk.maxTargets ?? 2
          },
          dataQualityState: latestEntry.complete && latestTrend.complete ? "HEALTHY" : "INCOMPLETE"
        });
        if (!policy.valid || policy.grossRewardRisk.length === 0) { rejected++; continue; }
        const conflicting = await openSignalConflicts(symbol, plan.timeframe, result.direction, new Date(Date.now() - plan.expiryMs), {
          crossTimeframe: true,
          checkSameDirection: true
        });
        const hasConflict = conflicting.some((c) => c.direction !== result.direction || c.timeframe === plan.timeframe);
        if (hasConflict) { conflicts++; continue; }
        const snapshot = buildMarketIntelligenceSnapshot({
          symbol,
          market: marketType,
          provider,
          snapshotTimestamp: latestEntry.closeTime,
          primaryTimeframe: plan.timeframe,
          candlesByTimeframe: {
            [plan.timeframe]: entry,
            [plan.confirmationTimeframe]: trend
          }
        });
        const intelEval = evaluateSignalWithIntelligence({
          snapshot,
          strategyKey: strategy.key,
          strategyVersion: strategy.version,
          direction: result.direction,
          entry: result.candidate.entry,
          stopLoss: result.candidate.stopLoss,
          targets: result.candidate.targets,
          quantitativeValid: policy.valid,
          strategyEnabled: strategy.enabled,
          strategyApproved: strategy.approved,
          instrumentAvailable: instrument.available
        });
        if (!intelEval.eligible) { rejected++; continue; }

        const quality = scoreOpportunity(result.scoreFactors);
        const initialRisk = computeInitialRisk({
          symbol,
          direction: result.direction,
          entryPrice: result.candidate.entry,
          stopLossPrice: result.candidate.stopLoss,
          targets: result.candidate.targets,
          priceTickSize: 0.0001
        });
        if (!initialRisk.valid) { rejected++; continue; }
        const sizing = computePositionSizing({
          initialRisk,
          precision: {
            symbol,
            priceTickSize: 0.0001,
            qtyStepSize: 0.0001,
            minQty: 0.0001,
            contractMultiplier: 1,
            market: marketType
          },
          config: {
            mode: "FIXED_RISK_PCT",
            hypotheticalCapital: 10_000,
            riskPerTradePct: 1,
            maxPositionNotionalPct: 100
          }
        });
        const trigger = new Date(result.triggerCloseTime);
        const expiresAt = new Date(trigger.getTime() + plan.expiryMs);
        const publishedAt = new Date();
        const rationale = [
          `Trading style: ${plan.style}`,
          `Strategy: ${result.strategyName}`,
          ...(sizing.valid
            ? [
                `Hypothetical sizing (ref $10,000, 1% risk; actual user account exposure unknown): qty=${sizing.roundedQty.toFixed(4)}, notional=$${sizing.notionalValue.toFixed(2)}, estCost=$${sizing.estimatedRoundTripCostAmount.toFixed(2)}`
              ]
            : []),
          ...result.candidate.rationale
        ];
        const allWarnings = [...policy.volatilityWarnings, ...policy.liquidityWarnings, ...intelEval.advisoryWarnings];
        const message = formatSignalMessage({
          symbol,
          market: instrument.market,
          direction: result.direction,
          timeframe: plan.timeframe,
          tradingStyle: plan.style,
          confirmationTimeframe: plan.confirmationTimeframe,
          strategyName: result.strategyName,
          entry: result.candidate.entry,
          stop: result.candidate.stopLoss,
          targets: result.candidate.targets.map((price, index) => ({ price: String(price), allocationPct: index === 0 ? 50 : 50 })),
          rewardRisk: String(policy.grossRewardRisk[0]),
          qualityScore: String(quality.score),
          rationale,
          invalidation: result.candidate.invalidation,
          marketRegime: intelEval.explanation.primaryRegime,
          higherTimeframeContext: `${snapshot.multiTimeframe.higherTimeframeBias} (${snapshot.multiTimeframe.structuralAlignment})`,
          riskWarnings: allWarnings.length ? allWarnings : undefined,
          snapshotId: snapshot.snapshotId,
          expiresAt
        });

        const signal = await publishSignal({
          dedupeKey: `${symbol}:${plan.timeframe}:${strategy.key}:v${strategy.version}:${result.triggerCloseTime}`,
          instrumentId: instrument.id,
          strategyConfigId: strategy.id,
          market: instrument.market,
          symbol,
          direction: result.direction,
          entry: result.candidate.entry,
          stop: result.candidate.stopLoss,
          targets: result.candidate.targets,
          rr: policy.grossRewardRisk[0]!,
          timeframe: plan.timeframe,
          tradingStyle: plan.style,
          confirmationTimeframe: plan.confirmationTimeframe,
          strategyKey: strategy.key,
          strategyVersion: strategy.version,
          qualityScore: quality.score,
          qualityFactors: quality.breakdown,
          scoreFormulaVersion: quality.formulaVersion,
          invalidation: result.candidate.invalidation,
          rationale,
          publishedAt,
          expiresAt,
          message
        });
        if (signal) published++;
      }
    }
  }
  return { instruments: symbols.length, evaluated, published, skippedStale, missingInstruments, unavailable, rejected, conflicts };
}

const SHADOW_PLANS = [
  { timeframe: "15m", confirmationTimeframe: "1h", expiryMs: 3 * 60 * 60_000 },
  { timeframe: "1h", confirmationTimeframe: "4h", expiryMs: 12 * 60 * 60_000 },
  { timeframe: "4h", confirmationTimeframe: "1d", expiryMs: 48 * 60 * 60_000 },
  { timeframe: "1d", confirmationTimeframe: "1d", expiryMs: 7 * 24 * 60 * 60_000 }
] as const;

/**
 * Non-publishing continuous shadow evaluation cycle:
 * 1. Records job start/finish in shadow_job_runs.
 * 2. Uses shadow_checkpoints to evaluate only when new completed candles arrive.
 * 3. Persists new shadow evaluations + initial transitions.
 * 4. Updates open shadow evaluations against subsequent closed candles (+ LTF if available).
 * 5. Generates & persists daily/weekly reproducible shadow reports.
 */
export async function runShadowEvaluationCycle(
  strategyKeys: string[] = ["market-structure-continuation", "ema-trend-pullback"],
  jobId = `shadow_${Date.now()}`
) {
  const startedMs = Date.now();
  await recordShadowJobStart({ jobId, jobType: "shadow_cycle", timeframes: SHADOW_PLANS.map((p) => p.timeframe) });

  const registry = new StrategyEvaluationRegistry(CORE_STRATEGY_REGISTRY);
  await syncStrategyEvaluationRegistryDb(registry.list()).catch(() => undefined);
  const knowledgeService = await loadKnowledgePackFromDb()
    .then((pack) => new TradingKnowledgeService((pack as KnowledgePack | null) ?? null))
    .catch(() => new TradingKnowledgeService(null));
  const dedupeStore = new InMemoryEventDeduplicationStore();
  const existingSignals = await listStrategySignalsDb(undefined, 500).catch(() => []);
  const priorSignals: PriorSignalRecord[] = existingSignals.map((s) => ({
    signalKey: s.signalKey,
    eventKey: s.eventKey,
    instrument: s.instrument,
    strategyKey: s.strategyId,
    timeframe: s.timeframe,
    direction: s.direction as Direction,
    evaluatedAt: new Date(s.evaluatedAt).getTime(),
    isActive: s.status === "SHADOW_CANDIDATE" || s.status === "ACTIVE" || s.status === "ELIGIBLE"
  }));
  const cycleEvents: CanonicalMarketEvent[] = [];

  let setupsDetected = 0;
  let shadowEvaluated = 0;
  let outcomesUpdated = 0;
  let instrumentsProcessed = 0;
  let instrumentsSkipped = 0;
  const staleInstruments: string[] = [];

  try {
    for (const symbol of symbols) {
      try {
        const provider = forexSet.has(symbol) ? "twelve_data" : "binance_usdm";
        const instrument = await findInstrument(provider, symbol);
        if (!instrument || !instrument.enabled || !instrument.available) {
          instrumentsSkipped++;
          continue;
        }

        let symbolHadData = false;
        for (const plan of SHADOW_PLANS) {
          const [entryRows, trendRows] = await Promise.all([
            readRecentCandles(instrument.id, plan.timeframe, 350),
            readRecentCandles(instrument.id, plan.confirmationTimeframe, 350)
          ]);
          const entry = toCore(entryRows);
          const trend = toCore(trendRows);
          if (entry.length < 60 || trend.length < 60) continue;
          const latestEntry = entry[entry.length - 1]!;
          const latestTrend = trend[trend.length - 1]!;
          if (!latestEntry.complete || !latestTrend.complete) continue;
          symbolHadData = true;

          const ckpt = await getShadowCheckpoint(symbol, plan.timeframe);
          if (ckpt && ckpt.lastCandleCloseTime.getTime() >= latestEntry.closeTime) {
            continue;
          }

          const setups = detectSetups({ symbol, timeframe: plan.timeframe, entryCandles: entry, trendCandles: trend });
          setupsDetected += setups.length;

          const detectedEvents = detectCanonicalMarketEvents({
            symbol,
            provider,
            timeframe: plan.timeframe,
            candles: entry,
            trendCandles: trend,
            evaluationTimestamp: latestEntry.closeTime
          });
          const eventIdByKey = new Map<string, string>();
          for (const ev of detectedEvents) {
            dedupeStore.registerEvent(ev);
            cycleEvents.push(ev);
            const persistedEv = await upsertCanonicalMarketEvent({
              eventKey: ev.eventKey,
              instrument: ev.instrument,
              provider: ev.provider,
              eventType: ev.eventType,
              direction: ev.direction,
              timeframe: ev.timeframe,
              originTimestamp: new Date(ev.originTimestamp),
              confirmationTimestamp: new Date(ev.confirmationTimestamp),
              expiresAtTimestamp: new Date(ev.expiresAtTimestamp),
              referencePrice: normalizeEventPrice(ev.instrument, ev.referencePrice),
              structuralLevel: normalizeEventPrice(ev.instrument, ev.structuralLevel),
              parentEventKey: ev.parentEventKey,
              detectionVersion: ev.detectionVersion,
              state: ev.state,
              eventMetadata: ev.metadata
            });
            eventIdByKey.set(ev.eventKey, persistedEv.event.id);
          }

          const marketType: "crypto_perpetual" | "forex" = instrument.market === "forex" ? "forex" : "crypto_perpetual";
          const snapshot = buildMarketIntelligenceSnapshot({
            symbol,
            market: marketType,
            provider,
            snapshotTimestamp: latestEntry.closeTime,
            primaryTimeframe: plan.timeframe,
            candlesByTimeframe: { [plan.timeframe]: entry, [plan.confirmationTimeframe]: trend }
          });
          await persistMarketIntelligenceSnapshot({
            snapshotId: snapshot.snapshotId,
            symbol,
            market: instrument.market,
            provider,
            snapshotTimestamp: new Date(snapshot.snapshotTimestamp),
            dataQualityState: snapshot.overallDataQualityState,
            intelligenceState: snapshot.intelligenceState,
            aiStatus: snapshot.aiStatus,
            primaryRegime: snapshot.multiTimeframe.timeframes[plan.timeframe]?.regime.regime ?? "UNCERTAIN",
            higherTimeframeBias: snapshot.multiTimeframe.higherTimeframeBias,
            structuralAlignment: snapshot.multiTimeframe.structuralAlignment,
            payload: snapshot as unknown as Record<string, unknown>,
            calculationVersions: snapshot.calculationVersions
          });

          for (const key of strategyKeys) {
            const pipeRes = evaluateStrategyWithIntegrity({
              symbol,
              provider,
              market: marketType,
              timeframe: plan.timeframe,
              confirmationTimeframe: plan.confirmationTimeframe,
              entryCandles: entry,
              trendCandles: trend,
              knowledgeService,
              strategyId: key,
              registry,
              dedupeStore,
              priorSignals,
              allowShadowWhenDisabled: true,
              instrumentAvailable: instrument.available,
              dataQualityState: snapshot.overallDataQualityState
            });

            if (pipeRes.status === "NO_SETUP") continue;
            if (pipeRes.status === "REJECTED" && pipeRes.rejection) {
              await persistStrategyRejectionDb({
                rejectionKey: pipeRes.rejection.rejectionKey,
                eventKey: pipeRes.rejection.eventKey,
                strategyId: pipeRes.rejection.strategyId,
                strategyVersion: pipeRes.rejection.strategyVersion,
                instrument: pipeRes.rejection.instrument,
                timeframe: pipeRes.rejection.timeframe,
                direction: pipeRes.rejection.direction,
                rejectionCode: pipeRes.rejection.rejectionCode,
                stage: pipeRes.rejection.stage,
                reason: pipeRes.rejection.reason,
                evaluatedAt: new Date(pipeRes.rejection.evaluatedAt)
              });
              continue;
            }

            const result = pipeRes.strategyResult;
            const canonicalEvent = pipeRes.canonicalEvent;
            if (!result || !canonicalEvent || !pipeRes.signalKey) continue;

            let eventDbId = eventIdByKey.get(canonicalEvent.eventKey);
            if (!eventDbId) {
              const upserted = await upsertCanonicalMarketEvent({
                eventKey: canonicalEvent.eventKey,
                instrument: canonicalEvent.instrument,
                provider: canonicalEvent.provider,
                eventType: canonicalEvent.eventType,
                direction: canonicalEvent.direction,
                timeframe: canonicalEvent.timeframe,
                originTimestamp: new Date(canonicalEvent.originTimestamp),
                confirmationTimestamp: new Date(canonicalEvent.confirmationTimestamp),
                expiresAtTimestamp: new Date(canonicalEvent.expiresAtTimestamp),
                referencePrice: normalizeEventPrice(canonicalEvent.instrument, canonicalEvent.referencePrice),
                structuralLevel: normalizeEventPrice(canonicalEvent.instrument, canonicalEvent.structuralLevel),
                parentEventKey: canonicalEvent.parentEventKey,
                detectionVersion: canonicalEvent.detectionVersion,
                state: canonicalEvent.state,
                eventMetadata: canonicalEvent.metadata
              });
              eventDbId = upserted.event.id;
            }

            const expiresAt = new Date(result.triggerCloseTime + plan.expiryMs);
            const sigRes = await persistStrategySignalDb({
              signalKey: pipeRes.signalKey,
              eventId: eventDbId,
              eventKey: canonicalEvent.eventKey,
              strategyId: key,
              strategyVersion: registry.get(key)?.strategyVersion ?? result.strategyVersion,
              configHash: registry.get(key)?.configHash ?? "default",
              instrument: symbol,
              provider,
              timeframe: plan.timeframe,
              direction: result.direction,
              status: "SHADOW_CANDIDATE",
              entryPrice: normalizeEventPrice(symbol, result.candidate.entry),
              stopLoss: normalizeEventPrice(symbol, result.candidate.stopLoss),
              targets: result.candidate.targets,
              evaluatedAt: new Date(result.triggerCloseTime),
              expiresAt,
              metadata: { snapshotId: snapshot.snapshotId, eventType: canonicalEvent.eventType }
            });
            if (sigRes.isDuplicate) continue;

            priorSignals.push({
              signalKey: pipeRes.signalKey,
              eventKey: canonicalEvent.eventKey,
              instrument: symbol,
              strategyKey: key,
              timeframe: plan.timeframe,
              direction: result.direction,
              evaluatedAt: result.triggerCloseTime,
              isActive: true
            });

            const risk = assessSignalRisk({
              direction: result.direction,
              entry: result.candidate.entry,
              stopLoss: result.candidate.stopLoss,
              targets: result.candidate.targets,
              timeframe: plan.timeframe,
              market: marketType,
              policy: { minimumRewardRisk: resolveStrategyConfig().minRewardRisk, maximumStopDistancePct: 5, maxTargets: 2 },
              dataQualityState: snapshot.overallDataQualityState
            });
            const intelEval = evaluateSignalWithIntelligence({
              snapshot,
              strategyKey: key,
              strategyVersion: 1,
              direction: result.direction,
              entry: result.candidate.entry,
              stopLoss: result.candidate.stopLoss,
              targets: result.candidate.targets,
              quantitativeValid: risk.valid,
              strategyEnabled: false,
              strategyApproved: false,
              instrumentAvailable: instrument.available
            });
            const nonStrategyBlockers = [...intelEval.hardBlockers, ...risk.reasons].filter(
              (b) => b !== "strategy_disabled" && b !== "strategy_unapproved"
            );
            const quantRejected = nonStrategyBlockers.length > 0;
            const saved = await persistShadowSignalEvaluation({
              evaluationKey: `shadow:${pipeRes.signalKey}`,
              snapshotId: snapshot.snapshotId,
              symbol,
              timeframe: plan.timeframe,
              strategyKey: key,
              strategyVersion: 1,
              direction: result.direction,
              eligible: intelEval.eligible && risk.valid,
              hardBlockers: [...intelEval.hardBlockers, ...risk.reasons],
              advisoryWarnings: [...intelEval.advisoryWarnings, ...risk.volatilityWarnings, ...risk.liquidityWarnings],
              preservedLevels: intelEval.preservedLevels,
              explanation: {
                regime: intelEval.explanation.primaryRegime,
                mtfBias: snapshot.multiTimeframe.higherTimeframeBias,
                setupsDetected: setups.map((s) => s.family),
                costedRewardRisk: risk.costedRewardRisk,
                canonicalEventKey: canonicalEvent.eventKey,
                signalKey: pipeRes.signalKey,
                ...(pipeRes.knowledgeContext
                  ? {
                      knowledgeStatus: pipeRes.knowledgeContext.status,
                      knowledgeCitations: pipeRes.knowledgeContext.citations.map((c) => c.citationTag),
                      knowledgeRules: pipeRes.knowledgeContext.matchedRules.map((r) => r.ruleId),
                      knowledgeConflicts: pipeRes.knowledgeContext.conflicts.map((cf) => cf.conflictKey)
                    }
                  : {})
              },
              evaluatedAt: new Date(result.triggerCloseTime),
              expiresAt,
              lifecycleState: quantRejected ? "CANCELLED" : "ACTIVE",
              outcomeStatus: quantRejected ? "INVALIDATED" : "PENDING"
            });
            if (saved) {
              await persistShadowTransitions(saved.id, [
                {
                  fromState: null,
                  toState: "DETECTED",
                  timestamp: result.triggerCloseTime,
                  trigger: "strategy_setup_detected",
                  candleRef: `t:${result.triggerCloseTime}`,
                  priceEvidence: result.candidate.entry,
                  calculationVersion: SHADOW_CALCULATION_VERSION
                },
                {
                  fromState: "DETECTED",
                  toState: quantRejected ? "CANCELLED" : "ACTIVE",
                  timestamp: result.triggerCloseTime,
                  trigger: quantRejected ? `rejected_at_gate:${nonStrategyBlockers[0]}` : "immediate_market_shadow_entry",
                  candleRef: `t:${result.triggerCloseTime}`,
                  priceEvidence: result.candidate.entry,
                  calculationVersion: SHADOW_CALCULATION_VERSION
                }
              ]);
              shadowEvaluated++;
            }
          }

          await upsertShadowCheckpoint({
            symbol,
            timeframe: plan.timeframe,
            lastCandleCloseTime: new Date(latestEntry.closeTime),
            lastSnapshotId: snapshot.snapshotId,
            lastJobId: jobId
          });
        }

        if (symbolHadData) instrumentsProcessed++;
        else {
          instrumentsSkipped++;
          staleInstruments.push(symbol);
        }
      } catch {
        instrumentsSkipped++;
        staleInstruments.push(symbol);
      }
    }

    // Cluster correlated events detected in this cycle
    if (cycleEvents.length >= 3) {
      const clusters = clusterMarketEvents({ events: cycleEvents, evaluationTimestamp: Date.now() });
      for (const clu of clusters) {
        await persistMarketEventClusterDb({
          clusterKey: clu.clusterKey,
          clusterVersion: clu.clusterVersion,
          detectionTimestamp: new Date(clu.detectionTimestamp),
          windowMs: clu.windowMs,
          timeframe: clu.timeframe,
          dominantDirection: clu.dominantDirection,
          leadInstrument: clu.leadInstrument,
          memberEventKeys: clu.memberEventKeys,
          memberInstruments: clu.memberInstruments,
          directionalAlignmentPct: clu.directionalAlignmentPct.toFixed(2),
          avgBtcCorrelation: clu.avgBtcCorrelation !== null ? clu.avgBtcCorrelation.toFixed(4) : null,
          evidenceStrength: clu.evidenceStrength,
          notes: clu.notes
        }).catch(() => undefined);
      }
    }

    // Track open shadow evaluations against subsequent closed candles
    const openRows = await listOpenShadowEvaluations(200);
    for (const row of openRows) {
      const provider = forexSet.has(row.symbol) ? "twelve_data" : "binance_usdm";
      const instrument = await findInstrument(provider, row.symbol);
      if (!instrument) continue;
      const subsequentRows = await readRecentCandles(instrument.id, row.timeframe, 200);
      const subsequentCandles = toCore(subsequentRows);
      if (!subsequentCandles.length) continue;
      const ltfRows = row.timeframe !== "1m" ? await readRecentCandles(instrument.id, "1m", 500) : [];
      const lowerTimeframeCandles = toCore(ltfRows);

      const levels = row.preservedLevels as { entry?: number; stopLoss?: number; targets?: number[] };
      if (typeof levels.entry !== "number" || typeof levels.stopLoss !== "number" || !Array.isArray(levels.targets)) continue;

      const expiresAtMs = row.expiresAt ? new Date(row.expiresAt).getTime() : new Date(row.evaluatedAt).getTime() + 12 * 3_600_000;
      const outcome = evaluateShadowLifecycle({
        direction: row.direction as Direction,
        entry: levels.entry,
        stopLoss: levels.stopLoss,
        targets: levels.targets,
        evaluatedAt: new Date(row.evaluatedAt).getTime(),
        expiresAt: expiresAtMs,
        ...(lowerTimeframeCandles.length ? { lowerTimeframeCandles } : {}),
        subsequentCandles
      });

      await persistShadowTransitions(row.id, outcome.transitions);
      await updateShadowOutcome({
        evaluationId: row.id,
        lifecycleState: outcome.lifecycleState,
        outcomeStatus: outcome.status,
        resolved: outcome.resolved,
        ambiguous: outcome.ambiguous,
        exitPrice: outcome.exitPrice,
        exitTime: outcome.exitTime,
        netReturnPct: outcome.netReturnPct,
        netR: outcome.netR,
        maePct: outcome.maePct,
        mfePct: outcome.mfePct,
        holdingHours: outcome.holdingHours,
        lastTrackedCandleAt: subsequentCandles.at(-1) ? new Date(subsequentCandles.at(-1)!.closeTime) : null
      });
      if (outcome.resolved || outcome.ambiguous) outcomesUpdated++;
    }

    // Generate & persist reproducible daily shadow report
    const now = new Date();
    const dayKey = now.toISOString().slice(0, 10);
    const dayStart = new Date(`${dayKey}T00:00:00.000Z`);
    const [recentRows, summary] = await Promise.all([listShadowSignalEvaluations(undefined, 500), getShadowEvaluationSummary()]);
    const accountingItems: ShadowAccountingInput[] = recentRows.map((r) => {
      const exp = (r.explanation ?? {}) as { regime?: string };
      return {
        id: r.id,
        symbol: r.symbol,
        timeframe: r.timeframe,
        strategyKey: r.strategyKey,
        direction: r.direction as Direction,
        regime: exp.regime ?? "UNCERTAIN",
        dataQualityState: "HEALTHY",
        eligible: r.eligible,
        evaluatedAt: new Date(r.evaluatedAt).getTime(),
        outcome: {
          status: r.outcomeStatus as ShadowOutcomeStatus,
          lifecycleState: r.lifecycleState as ShadowAccountingInput["outcome"]["lifecycleState"],
          resolved: r.resolved,
          ambiguous: r.ambiguous,
          exitPrice: r.exitPrice ? Number(r.exitPrice) : null,
          exitTime: r.exitTime ? new Date(r.exitTime).getTime() : null,
          holdingHours: r.holdingHours ? Number(r.holdingHours) : 0,
          maePct: r.maePct ? Number(r.maePct) : 0,
          mfePct: r.mfePct ? Number(r.mfePct) : 0,
          grossReturnPct: r.netReturnPct ? Number(r.netReturnPct) : null,
          netReturnPct: r.netReturnPct ? Number(r.netReturnPct) : null,
          realizedR: r.netR ? Number(r.netR) : null,
          netR: r.netR ? Number(r.netR) : null,
          costPct: 0.1,
          transitions: []
        }
      };
    });
    const dailyReport = buildShadowPeriodReport({
      reportType: "daily",
      periodStartIso: dayStart.toISOString(),
      periodEndIso: now.toISOString(),
      items: accountingItems,
      instrumentsEvaluated: instrumentsProcessed,
      instrumentsSkipped,
      staleInstruments,
      rejectionReasons: summary.rejectionReasons
    });
    await persistShadowReport({
      reportKey: `daily:${dayKey}`,
      reportType: "daily",
      periodStart: dayStart,
      periodEnd: now,
      calculationVersion: SHADOW_CALCULATION_VERSION,
      payload: dailyReport as unknown as Record<string, unknown>
    });

    await recordShadowJobFinish({
      jobId,
      status: staleInstruments.length > 0 && instrumentsProcessed > 0 ? "PARTIAL" : "COMPLETED",
      durationMs: Date.now() - startedMs,
      instrumentsProcessed,
      instrumentsSkipped,
      setupsDetected,
      evaluationsCreated: shadowEvaluated,
      outcomesUpdated,
      details: { staleInstruments, eligiblePublished: 0 }
    });

    return { setupsDetected, shadowEvaluated, outcomesUpdated, instrumentsProcessed, instrumentsSkipped, eligiblePublished: 0 };
  } catch (err) {
    await recordShadowJobFinish({
      jobId,
      status: "FAILED",
      durationMs: Date.now() - startedMs,
      instrumentsProcessed,
      instrumentsSkipped,
      setupsDetected,
      evaluationsCreated: shadowEvaluated,
      outcomesUpdated,
      errorMessage: err instanceof Error ? err.message.slice(0, 300) : "shadow cycle failed"
    });
    throw err;
  }
}
