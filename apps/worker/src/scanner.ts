import {
  assessSignalRisk,
  buildMarketIntelligenceSnapshot,
  detectSetups,
  evaluateSignalWithIntelligence,
  evaluateStrategy,
  resolveStrategyConfig,
  scoreOpportunity,
  type Candle,
  type StrategyConfig
} from "@signal-engine/core";
import { persistMarketIntelligenceSnapshot, persistShadowSignalEvaluation } from "@signal-engine/database";
import { findEnabledStrategies, findInstrument, publishSignal, readRecentCandles } from "@signal-engine/database/scanner-repository";
import { openSignalConflicts } from "@signal-engine/database/system-repository";
import { formatSignalMessage } from "./format.js";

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
  { timeframe: "4h", confirmationTimeframe: "1d", style: "swing", maxEntryAgeMs: 12 * 60 * 60_000, maxTrendAgeMs: 36 * 60 * 60_000, expiryMs: 48 * 60 * 60_000 }
] as const;

const crypto = (process.env.CRYPTO_SYMBOLS ?? "BTCUSDT,ETHUSDT,BNBUSDT,SOLUSDT,XRPUSDT,DOGEUSDT,ADAUSDT,LINKUSDT,AVAXUSDT,LTCUSDT,DOTUSDT,TRXUSDT,TONUSDT,SUIUSDT,NEARUSDT,APTUSDT,ARBUSDT,OPUSDT,UNIUSDT,BCHUSDT")
  .split(",").map((value) => value.trim()).filter(Boolean);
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

        const risk = (strategy.riskConfig ?? {}) as { minimumRewardRisk?: number; maximumStopDistancePct?: number; maxTargets?: number };
        const policy = assessSignalRisk({
          direction: result.direction,
          entry: result.candidate.entry,
          stopLoss: result.candidate.stopLoss,
          targets: result.candidate.targets,
          policy: {
            minimumRewardRisk: risk.minimumRewardRisk ?? config.minRewardRisk,
            maximumStopDistancePct: risk.maximumStopDistancePct ?? 5,
            maxTargets: risk.maxTargets ?? 2
          },
          dataQualityState: "HEALTHY"
        });
        if (!policy.valid || policy.grossRewardRisk.length === 0) { rejected++; continue; }
        const conflicting = await openSignalConflicts(symbol, plan.timeframe, result.direction, new Date(Date.now() - plan.expiryMs));
        if (conflicting.length) { conflicts++; continue; }

        const marketType: "crypto_perpetual" | "forex" = instrument.market === "forex" ? "forex" : "crypto_perpetual";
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
        const trigger = new Date(result.triggerCloseTime);
        const expiresAt = new Date(trigger.getTime() + plan.expiryMs);
        const publishedAt = new Date();
        const rationale = [`Trading style: ${plan.style}`, `Strategy: ${result.strategyName}`, ...result.candidate.rationale];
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

/**
 * Non-publishing shadow evaluation cycle: detects setups, builds intelligence snapshots,
 * evaluates candidate strategies with costed risk & intelligence blockers, and persists
 * shadow records without publishing signals or sending Telegram notifications.
 */
export async function runShadowEvaluationCycle(strategyKeys: string[] = ["market-structure-continuation", "ema-trend-pullback"]) {
  let setupsDetected = 0;
  let shadowEvaluated = 0;

  for (const symbol of symbols) {
    const provider = forexSet.has(symbol) ? "twelve_data" : "binance_usdm";
    const instrument = await findInstrument(provider, symbol);
    if (!instrument || !instrument.enabled || !instrument.available) continue;

    for (const plan of scanPlans.filter((p) => p.timeframe === "1h" || p.timeframe === "4h")) {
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

      const setups = detectSetups({ symbol, timeframe: plan.timeframe, entryCandles: entry, trendCandles: trend });
      setupsDetected += setups.length;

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
        const result = evaluateStrategy(key, { symbol, timeframe: plan.timeframe, entryCandles: entry, trendCandles: trend });
        if (!result) continue;
        const risk = assessSignalRisk({
          direction: result.direction,
          entry: result.candidate.entry,
          stopLoss: result.candidate.stopLoss,
          targets: result.candidate.targets,
          policy: { minimumRewardRisk: 2, maximumStopDistancePct: 5, maxTargets: 2 },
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
        await persistShadowSignalEvaluation({
          evaluationKey: `shadow:${symbol}:${plan.timeframe}:${key}:${result.triggerCloseTime}`,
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
            costedRewardRisk: risk.costedRewardRisk
          },
          evaluatedAt: new Date(result.triggerCloseTime)
        });
        shadowEvaluated++;
      }
    }
  }
  return { setupsDetected, shadowEvaluated, eligiblePublished: 0 };
}
