import { computeTradeCostBreakdown, COST_MODELS, type CostModelSpec, type TradeCostBreakdown } from "./cost-model.js";
import type { Candle, Direction } from "./index.js";

export const TRADE_OUTCOME_ENGINE_VERSION = "outcome-v3";

export type IntrabarPolicy = "AMBIGUOUS" | "CONSERVATIVE_STOP_FIRST";
export type GapPolicy = "REALISTIC_OPEN" | "CONSERVATIVE_CAP_TARGET";

export type ExitLegReason =
  | "TARGET_1"
  | "TARGET_2"
  | "STOP_LOSS"
  | "EXPIRY"
  | "INVALIDATION";

export type FillType =
  | "TARGET_TOUCH"
  | "GAP_TARGET"
  | "STOP_TOUCH"
  | "GAP_STOP"
  | "CLOSE_EXPIRY"
  | "CLOSE_INVALIDATION";

export type PositionExitLeg = {
  legIndex: number;
  reason: ExitLegReason;
  allocationPct: number;
  triggerPrice: number;
  fillPrice: number;
  fillType: FillType;
  timestamp: number;
  grossReturnPct: number;
  costBreakdown: TradeCostBreakdown;
  netReturnPct: number;
};

export type TradeOutcomeStatus =
  | "STOP_LOSS_HIT"
  | "TARGET_1_HIT"
  | "TARGET_2_HIT"
  | "TP1_THEN_STOP_LOSS"
  | "TP1_THEN_EXPIRED"
  | "EXPIRED"
  | "INVALIDATED"
  | "AMBIGUOUS_INTRABAR"
  | "OPEN"
  | "PARTIAL_OPEN"
  | "REJECTED_INVALID_SETUP";

export type TradeExcursionMetrics = {
  maePrice: number;
  mfePrice: number;
  maePct: number;
  mfePct: number;
  maeR: number;
  mfeR: number;
  timeToMaeMs: number;
  timeToMfeMs: number;
  timeToFirstFavorableMs: number | null;
  timeToFirstAdverseMs: number | null;
  uncapturedFavorableR: number | null;
  hadLargeMfeBeforeStop: boolean;
  immediateAdverseMove: boolean;
};

export type SimulatedTradeOutcome = {
  engineVersion: string;
  valid: boolean;
  validationErrors: string[];
  status: TradeOutcomeStatus;
  resolved: boolean;
  ambiguous: boolean;
  direction: Direction;
  entryTimestamp: number;
  entryPrice: number;
  stopLossPrice: number;
  effectiveStopLossPrice: number;
  targets: number[];
  initialRiskPrice: number;
  initialRiskPct: number;
  exitTimestamp: number | null;
  exitPrice: number | null;
  holdingHours: number;
  exitLegs: PositionExitLeg[];
  remainingAllocationPct: number;
  grossReturnPct: number | null;
  costBreakdown: TradeCostBreakdown | null;
  netReturnPct: number | null;
  realizedR: number | null;
  netR: number | null;
  excursion: TradeExcursionMetrics;
  duplicateCandlesIgnored: number;
  missingCandleGapsDetected: number;
  ltfResolvedCollisions: number;
};

function computeReturnPct(direction: Direction, entry: number, exit: number): number {
  return direction === "LONG" ? ((exit - entry) / entry) * 100 : ((entry - exit) / entry) * 100;
}

function isValidCandle(c: Candle): boolean {
  return (
    c.complete &&
    Number.isFinite(c.openTime) &&
    Number.isFinite(c.closeTime) &&
    c.closeTime > c.openTime &&
    Number.isFinite(c.open) &&
    Number.isFinite(c.high) &&
    Number.isFinite(c.low) &&
    Number.isFinite(c.close) &&
    c.open > 0 &&
    c.high > 0 &&
    c.low > 0 &&
    c.close > 0 &&
    c.high >= Math.max(c.open, c.close, c.low) &&
    c.low <= Math.min(c.open, c.close, c.high)
  );
}

function resolveStopFill(direction: Direction, stopPrice: number, barOpen: number): { fillPrice: number; isGap: boolean } {
  if (direction === "LONG" && barOpen < stopPrice) return { fillPrice: barOpen, isGap: true };
  if (direction === "SHORT" && barOpen > stopPrice) return { fillPrice: barOpen, isGap: true };
  return { fillPrice: stopPrice, isGap: false };
}

function resolveTargetFill(
  direction: Direction,
  targetPrice: number,
  barOpen: number,
  gapPolicy: GapPolicy
): { fillPrice: number; isGap: boolean } {
  const isGap = direction === "LONG" ? barOpen > targetPrice : barOpen < targetPrice;
  if (!isGap) return { fillPrice: targetPrice, isGap: false };
  if (gapPolicy === "CONSERVATIVE_CAP_TARGET") {
    return { fillPrice: targetPrice, isGap: true };
  }
  return { fillPrice: barOpen, isGap: true };
}

export function simulateTradeOutcome(input: {
  symbol?: string;
  market?: string;
  direction: Direction;
  entry: number;
  stopLoss: number;
  targets: number[];
  evaluatedAt: number;
  expiresAt: number;
  subsequentCandles: Candle[];
  lowerTimeframeCandles?: Candle[];
  costModel?: CostModelSpec;
  intrabarPolicy?: IntrabarPolicy;
  gapPolicy?: GapPolicy;
  tp1AllocationPct?: number;
  moveStopToBreakevenOnTp1?: boolean;
  invalidationPrice?: number;
  requireEntryTouch?: boolean;
  expectedBarMs?: number;
}): SimulatedTradeOutcome {
  const errors: string[] = [];
  if (!Number.isFinite(input.entry) || input.entry <= 0) errors.push("Entry must be finite and positive");
  if (!Number.isFinite(input.stopLoss) || input.stopLoss <= 0) errors.push("Stop-loss must be finite and positive");
  if (!Number.isFinite(input.evaluatedAt) || !Number.isFinite(input.expiresAt) || input.expiresAt <= input.evaluatedAt) {
    errors.push("Invalid evaluation or expiry timestamp");
  }
  const isLong = input.direction === "LONG";
  const initialRiskPrice = isLong ? input.entry - input.stopLoss : input.stopLoss - input.entry;
  if (!Number.isFinite(initialRiskPrice) || initialRiskPrice <= 0) {
    errors.push("Zero or negative risk distance");
  }
  if (!input.targets.length) {
    errors.push("At least one target is required");
  } else {
    for (const t of input.targets) {
      if (!Number.isFinite(t) || t <= 0) errors.push("Target must be finite and positive");
      else if (isLong ? t <= input.entry : t >= input.entry) errors.push("Target is on invalid side of entry");
    }
    if (input.targets.length > 1 && (isLong ? input.targets[1]! < input.targets[0]! : input.targets[1]! > input.targets[0]!)) {
      errors.push("Targets must be ordered monotonically away from entry");
    }
  }

  const emptyExcursion: TradeExcursionMetrics = {
    maePrice: 0,
    mfePrice: 0,
    maePct: 0,
    mfePct: 0,
    maeR: 0,
    mfeR: 0,
    timeToMaeMs: 0,
    timeToMfeMs: 0,
    timeToFirstFavorableMs: null,
    timeToFirstAdverseMs: null,
    uncapturedFavorableR: null,
    hadLargeMfeBeforeStop: false,
    immediateAdverseMove: false
  };

  if (errors.length > 0) {
    return {
      engineVersion: TRADE_OUTCOME_ENGINE_VERSION,
      valid: false,
      validationErrors: errors,
      status: "REJECTED_INVALID_SETUP",
      resolved: false,
      ambiguous: false,
      direction: input.direction,
      entryTimestamp: input.evaluatedAt,
      entryPrice: input.entry,
      stopLossPrice: input.stopLoss,
      effectiveStopLossPrice: input.stopLoss,
      targets: input.targets,
      initialRiskPrice: Math.max(0, initialRiskPrice),
      initialRiskPct: input.entry > 0 ? Number(((Math.max(0, initialRiskPrice) / input.entry) * 100).toFixed(6)) : 0,
      exitTimestamp: null,
      exitPrice: null,
      holdingHours: 0,
      exitLegs: [],
      remainingAllocationPct: 100,
      grossReturnPct: null,
      costBreakdown: null,
      netReturnPct: null,
      realizedR: null,
      netR: null,
      excursion: emptyExcursion,
      duplicateCandlesIgnored: 0,
      missingCandleGapsDetected: 0,
      ltfResolvedCollisions: 0
    };
  }

  const initialRiskPct = (initialRiskPrice / input.entry) * 100;
  const costModel = input.costModel ?? COST_MODELS["cost-v1-10bps"]!;
  const intrabarPolicy: IntrabarPolicy = input.intrabarPolicy ?? "AMBIGUOUS";
  const gapPolicy: GapPolicy = input.gapPolicy ?? "REALISTIC_OPEN";
  const tp1 = input.targets[0]!;
  const tp2 = input.targets[1];
  const tp1AllocPct = tp2 !== undefined ? (input.tp1AllocationPct ?? 50) : 100;
  const moveToBe = input.moveStopToBreakevenOnTp1 === true;

  // Filter valid closed candles strictly after evaluatedAt and deduplicate by openTime
  const rawClosed = input.subsequentCandles
    .filter((c) => c.closeTime > input.evaluatedAt && isValidCandle(c))
    .sort((a, b) => a.openTime - b.openTime);

  const closed: Candle[] = [];
  let duplicateCandlesIgnored = 0;
  let missingCandleGapsDetected = 0;
  const seenOpenTimes = new Set<number>();
  for (const c of rawClosed) {
    if (seenOpenTimes.has(c.openTime)) {
      duplicateCandlesIgnored += 1;
      continue;
    }
    if (closed.length > 0 && input.expectedBarMs && c.openTime - closed[closed.length - 1]!.openTime > input.expectedBarMs * 1.5) {
      missingCandleGapsDetected += 1;
    }
    seenOpenTimes.add(c.openTime);
    closed.push(c);
  }

  const seenLtfOpenTimes = new Set<number>();
  const ltf = (input.lowerTimeframeCandles ?? [])
    .filter((c) => c.closeTime > input.evaluatedAt && isValidCandle(c))
    .sort((a, b) => a.openTime - b.openTime)
    .filter((c) => {
      if (seenLtfOpenTimes.has(c.openTime)) return false;
      seenLtfOpenTimes.add(c.openTime);
      return true;
    });

  let active = !input.requireEntryTouch;
  let actualEntryTime = input.evaluatedAt;
  let activeStop = input.stopLoss;
  let tp1Hit = false;
  let remainingPct = 100;
  const exitLegs: PositionExitLeg[] = [];
  let ltfResolvedCollisions = 0;

  // Excursion tracking
  let maePrice = 0;
  let mfePrice = 0;
  let maePct = 0;
  let mfePct = 0;
  let timeToMaeMs = 0;
  let timeToMfeMs = 0;
  let timeToFirstFavorableMs: number | null = null;
  let timeToFirstAdverseMs: number | null = null;

  const updateExcursion = (bar: Candle) => {
    const elapsed = Math.max(0, bar.closeTime - actualEntryTime);
    const advPrice = Math.max(0, isLong ? input.entry - bar.low : bar.high - input.entry);
    const favPrice = Math.max(0, isLong ? bar.high - input.entry : input.entry - bar.low);
    const advPct = (advPrice / input.entry) * 100;
    const favPct = (favPrice / input.entry) * 100;

    if (advPrice > 0 && timeToFirstAdverseMs === null) timeToFirstAdverseMs = elapsed;
    if (favPrice > 0 && timeToFirstFavorableMs === null) timeToFirstFavorableMs = elapsed;
    if (advPct > maePct) {
      maePct = advPct;
      maePrice = advPrice;
      timeToMaeMs = elapsed;
    }
    if (favPct > mfePct) {
      mfePct = favPct;
      mfePrice = favPrice;
      timeToMfeMs = elapsed;
    }
  };

  const buildExcursion = (realizedR: number | null, status: TradeOutcomeStatus): TradeExcursionMetrics => {
    const maeR = initialRiskPct > 0 ? Number((maePct / initialRiskPct).toFixed(4)) : 0;
    const mfeR = initialRiskPct > 0 ? Number((mfePct / initialRiskPct).toFixed(4)) : 0;
    const uncapturedFavorableR = realizedR !== null ? Number(Math.max(0, mfeR - realizedR).toFixed(4)) : null;
    const hadLargeMfeBeforeStop =
      mfeR >= 1.0 && (status === "STOP_LOSS_HIT" || (realizedR !== null && realizedR < 0));
    const immediateAdverseMove =
      timeToFirstAdverseMs !== null && (timeToFirstFavorableMs === null || timeToFirstAdverseMs <= timeToFirstFavorableMs);
    return {
      maePrice: Number(maePrice.toFixed(6)),
      mfePrice: Number(mfePrice.toFixed(6)),
      maePct: Number(maePct.toFixed(4)),
      mfePct: Number(mfePct.toFixed(4)),
      maeR,
      mfeR,
      timeToMaeMs,
      timeToMfeMs,
      timeToFirstFavorableMs,
      timeToFirstAdverseMs,
      uncapturedFavorableR,
      hadLargeMfeBeforeStop,
      immediateAdverseMove
    };
  };

  const addExitLeg = (
    reason: ExitLegReason,
    allocPct: number,
    triggerPrice: number,
    fillPrice: number,
    fillType: FillType,
    timestamp: number,
    isGapExit: boolean
  ) => {
    const grossReturnPct = computeReturnPct(input.direction, input.entry, fillPrice);
    const holdingHours = Math.max(0, timestamp - actualEntryTime) / 3_600_000;
    const costBreakdown = computeTradeCostBreakdown({
      costModel,
      ...(input.symbol !== undefined ? { symbol: input.symbol } : {}),
      direction: input.direction,
      holdingHours,
      isGapExit,
      ...(input.market !== undefined ? { market: input.market } : {})
    });
    const netReturnPct = grossReturnPct - costBreakdown.totalCostPct;
    exitLegs.push({
      legIndex: exitLegs.length + 1,
      reason,
      allocationPct: allocPct,
      triggerPrice,
      fillPrice,
      fillType,
      timestamp,
      grossReturnPct: Number(grossReturnPct.toFixed(6)),
      costBreakdown,
      netReturnPct: Number(netReturnPct.toFixed(6))
    });
    remainingPct = Math.max(0, Number((remainingPct - allocPct).toFixed(6)));
  };

  const finalize = (status: TradeOutcomeStatus, resolved: boolean, ambiguous: boolean, exitTime: number | null, exitPrice: number | null): SimulatedTradeOutcome => {
    if (!resolved || exitLegs.length === 0) {
      return {
        engineVersion: TRADE_OUTCOME_ENGINE_VERSION,
        valid: true,
        validationErrors: [],
        status,
        resolved: false,
        ambiguous,
        direction: input.direction,
        entryTimestamp: actualEntryTime,
        entryPrice: input.entry,
        stopLossPrice: input.stopLoss,
        effectiveStopLossPrice: activeStop,
        targets: input.targets,
        initialRiskPrice: Number(initialRiskPrice.toFixed(6)),
        initialRiskPct: Number(initialRiskPct.toFixed(6)),
        exitTimestamp: exitTime,
        exitPrice: null,
        holdingHours: exitTime !== null ? Number((Math.max(0, exitTime - actualEntryTime) / 3_600_000).toFixed(2)) : 0,
        exitLegs,
        remainingAllocationPct: remainingPct,
        grossReturnPct: null,
        costBreakdown: null,
        netReturnPct: null,
        realizedR: null,
        netR: null,
        excursion: buildExcursion(null, status),
        duplicateCandlesIgnored,
        missingCandleGapsDetected,
        ltfResolvedCollisions
      };
    }

    const totalAlloc = exitLegs.reduce((s, l) => s + l.allocationPct, 0) || 100;
    const blendedGross = exitLegs.reduce((s, l) => s + (l.allocationPct / totalAlloc) * l.grossReturnPct, 0);
    const blendedNet = exitLegs.reduce((s, l) => s + (l.allocationPct / totalAlloc) * l.netReturnPct, 0);
    const blendedCost: TradeCostBreakdown = {
      costModelVersion: costModel.version,
      liquidityTier: exitLegs[0]!.costBreakdown.liquidityTier,
      tierMultiplier: exitLegs[0]!.costBreakdown.tierMultiplier,
      feePct: Number(exitLegs.reduce((s, l) => s + (l.allocationPct / totalAlloc) * l.costBreakdown.feePct, 0).toFixed(6)),
      spreadPct: Number(exitLegs.reduce((s, l) => s + (l.allocationPct / totalAlloc) * l.costBreakdown.spreadPct, 0).toFixed(6)),
      slippagePct: Number(exitLegs.reduce((s, l) => s + (l.allocationPct / totalAlloc) * l.costBreakdown.slippagePct, 0).toFixed(6)),
      fundingPct: Number(exitLegs.reduce((s, l) => s + (l.allocationPct / totalAlloc) * l.costBreakdown.fundingPct, 0).toFixed(6)),
      totalCostPct: Number(exitLegs.reduce((s, l) => s + (l.allocationPct / totalAlloc) * l.costBreakdown.totalCostPct, 0).toFixed(6))
    };

    const realizedR = initialRiskPct > 0 ? Number((blendedGross / initialRiskPct).toFixed(4)) : 0;
    const netR = initialRiskPct > 0 ? Number((blendedNet / initialRiskPct).toFixed(4)) : 0;
    const finalExitTime = exitTime ?? exitLegs[exitLegs.length - 1]!.timestamp;

    return {
      engineVersion: TRADE_OUTCOME_ENGINE_VERSION,
      valid: true,
      validationErrors: [],
      status,
      resolved: true,
      ambiguous: false,
      direction: input.direction,
      entryTimestamp: actualEntryTime,
      entryPrice: input.entry,
      stopLossPrice: input.stopLoss,
      effectiveStopLossPrice: activeStop,
      targets: input.targets,
      initialRiskPrice: Number(initialRiskPrice.toFixed(6)),
      initialRiskPct: Number(initialRiskPct.toFixed(6)),
      exitTimestamp: finalExitTime,
      exitPrice: exitPrice ?? exitLegs[exitLegs.length - 1]!.fillPrice,
      holdingHours: Number((Math.max(0, finalExitTime - actualEntryTime) / 3_600_000).toFixed(2)),
      exitLegs,
      remainingAllocationPct: 0,
      grossReturnPct: Number(blendedGross.toFixed(4)),
      costBreakdown: blendedCost,
      netReturnPct: Number(blendedNet.toFixed(4)),
      realizedR,
      netR,
      excursion: buildExcursion(realizedR, status),
      duplicateCandlesIgnored,
      missingCandleGapsDetected,
      ltfResolvedCollisions
    };
  };

  const processBar = (bar: Candle, allowLtf: boolean): SimulatedTradeOutcome | null => {
    if (bar.closeTime > input.expiresAt) {
      if (!active) {
        return {
          ...finalize("EXPIRED", true, false, bar.closeTime, bar.close),
          grossReturnPct: 0,
          netReturnPct: 0,
          realizedR: 0,
          netR: 0,
          exitLegs: [],
          remainingAllocationPct: 0
        };
      }
      addExitLeg("EXPIRY", remainingPct, bar.close, bar.close, "CLOSE_EXPIRY", bar.closeTime, false);
      return finalize(tp1Hit ? "TP1_THEN_EXPIRED" : "EXPIRED", true, false, bar.closeTime, bar.close);
    }

    if (!active) {
      if (input.invalidationPrice !== undefined) {
        const preInvalid = isLong ? bar.close < input.invalidationPrice : bar.close > input.invalidationPrice;
        if (preInvalid) {
          return {
            ...finalize("INVALIDATED", true, false, bar.closeTime, bar.close),
            grossReturnPct: 0,
            netReturnPct: 0,
            realizedR: 0,
            netR: 0,
            exitLegs: [],
            remainingAllocationPct: 0
          };
        }
      }
      const entryTouched = isLong ? bar.low <= input.entry : bar.high >= input.entry;
      if (!entryTouched) return null;
      active = true;
      actualEntryTime = bar.openTime;
    }

    updateExcursion(bar);

    const stopHit = isLong ? bar.low <= activeStop : bar.high >= activeStop;
    const tp2Hit = tp2 !== undefined && (isLong ? bar.high >= tp2 : bar.low <= tp2);
    const tp1HitBar = !tp1Hit && (isLong ? bar.high >= tp1 : bar.low <= tp1);
    const anyTargetHit = tp2Hit || tp1HitBar;

    if (stopHit && anyTargetHit) {
      if (allowLtf) {
        const subBars = ltf.filter((c) => c.openTime >= bar.openTime && c.closeTime <= bar.closeTime);
        if (subBars.length >= 2) {
          const snapTp1Hit = tp1Hit;
          const snapActiveStop = activeStop;
          const snapRemainingPct = remainingPct;
          const snapExitLegsLen = exitLegs.length;
          const snapMae = maePrice;
          const snapMfe = mfePrice;
          for (const sb of subBars) {
            const subRes = processBar(sb, false);
            if (subRes) {
              return { ...subRes, ltfResolvedCollisions: subRes.ltfResolvedCollisions + 1 };
            }
          }
          // Restore state if LTF subBars hit TP1 but failed to resolve the remaining position
          tp1Hit = snapTp1Hit;
          activeStop = snapActiveStop;
          remainingPct = snapRemainingPct;
          exitLegs.length = snapExitLegsLen;
          maePrice = snapMae;
          mfePrice = snapMfe;
        }
      }
      if (intrabarPolicy === "AMBIGUOUS") {
        return finalize("AMBIGUOUS_INTRABAR", false, true, bar.closeTime, null);
      }
      // CONSERVATIVE_STOP_FIRST
      const stopFill = resolveStopFill(input.direction, activeStop, bar.open);
      addExitLeg("STOP_LOSS", remainingPct, activeStop, stopFill.fillPrice, stopFill.isGap ? "GAP_STOP" : "STOP_TOUCH", bar.closeTime, stopFill.isGap);
      return finalize(tp1Hit ? "TP1_THEN_STOP_LOSS" : "STOP_LOSS_HIT", true, false, bar.closeTime, stopFill.fillPrice);
    }

    if (stopHit) {
      const stopFill = resolveStopFill(input.direction, activeStop, bar.open);
      addExitLeg("STOP_LOSS", remainingPct, activeStop, stopFill.fillPrice, stopFill.isGap ? "GAP_STOP" : "STOP_TOUCH", bar.closeTime, stopFill.isGap);
      return finalize(tp1Hit ? "TP1_THEN_STOP_LOSS" : "STOP_LOSS_HIT", true, false, bar.closeTime, stopFill.fillPrice);
    }

    if (tp2Hit && tp2 !== undefined) {
      if (!tp1Hit) {
        const tp1Fill = resolveTargetFill(input.direction, tp1, bar.open, gapPolicy);
        addExitLeg("TARGET_1", tp1AllocPct, tp1, tp1Fill.fillPrice, tp1Fill.isGap ? "GAP_TARGET" : "TARGET_TOUCH", bar.closeTime, tp1Fill.isGap);
        tp1Hit = true;
      }
      const tp2Fill = resolveTargetFill(input.direction, tp2, bar.open, gapPolicy);
      addExitLeg("TARGET_2", remainingPct, tp2, tp2Fill.fillPrice, tp2Fill.isGap ? "GAP_TARGET" : "TARGET_TOUCH", bar.closeTime, tp2Fill.isGap);
      return finalize("TARGET_2_HIT", true, false, bar.closeTime, tp2Fill.fillPrice);
    }

    if (tp1HitBar) {
      const tp1Fill = resolveTargetFill(input.direction, tp1, bar.open, gapPolicy);
      addExitLeg("TARGET_1", tp1AllocPct, tp1, tp1Fill.fillPrice, tp1Fill.isGap ? "GAP_TARGET" : "TARGET_TOUCH", bar.closeTime, tp1Fill.isGap);
      tp1Hit = true;
      if (moveToBe) {
        activeStop = input.entry;
      }
      if (tp2 === undefined || remainingPct <= 0.0001) {
        return finalize("TARGET_1_HIT", true, false, bar.closeTime, tp1Fill.fillPrice);
      }
    }

    if (input.invalidationPrice !== undefined && !tp1Hit) {
      const invalidated = isLong ? bar.close < input.invalidationPrice : bar.close > input.invalidationPrice;
      if (invalidated) {
        addExitLeg("INVALIDATION", remainingPct, input.invalidationPrice, bar.close, "CLOSE_INVALIDATION", bar.closeTime, false);
        return finalize("INVALIDATED", true, false, bar.closeTime, bar.close);
      }
    }

    return null;
  };

  for (const bar of closed) {
    const res = processBar(bar, true);
    if (res) return res;
  }

  const lastTime = closed.at(-1)?.closeTime ?? null;
  return finalize(tp1Hit ? "PARTIAL_OPEN" : "OPEN", false, false, lastTime, null);
}
