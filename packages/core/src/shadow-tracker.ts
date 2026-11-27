import type { Candle, Direction } from "./index.js";

export type ShadowLifecycleState =
  | "DETECTED"
  | "PENDING_CONFIRMATION"
  | "ACTIVE"
  | "TARGET_1_HIT"
  | "TARGET_2_HIT"
  | "STOP_LOSS_HIT"
  | "INVALIDATED"
  | "EXPIRED"
  | "CLOSED"
  | "CANCELLED"
  | "AMBIGUOUS_INTRABAR";

export type ShadowOutcomeStatus =
  | "PENDING"
  | "TARGET_1_HIT"
  | "TARGET_2_HIT"
  | "STOP_LOSS_HIT"
  | "EXPIRED"
  | "INVALIDATED"
  | "AMBIGUOUS_INTRABAR";

export const SHADOW_CALCULATION_VERSION = "shadow-lifecycle-v2";

export const VALID_SHADOW_TRANSITIONS: Record<ShadowLifecycleState, ShadowLifecycleState[]> = {
  DETECTED: ["PENDING_CONFIRMATION", "ACTIVE", "INVALIDATED", "EXPIRED", "CANCELLED"],
  PENDING_CONFIRMATION: ["ACTIVE", "INVALIDATED", "EXPIRED", "CANCELLED"],
  ACTIVE: ["TARGET_1_HIT", "TARGET_2_HIT", "STOP_LOSS_HIT", "INVALIDATED", "EXPIRED", "AMBIGUOUS_INTRABAR", "CANCELLED"],
  TARGET_1_HIT: ["TARGET_2_HIT", "STOP_LOSS_HIT", "INVALIDATED", "EXPIRED", "CLOSED", "AMBIGUOUS_INTRABAR"],
  TARGET_2_HIT: ["CLOSED"],
  STOP_LOSS_HIT: ["CLOSED"],
  INVALIDATED: ["CLOSED"],
  EXPIRED: ["CLOSED"],
  AMBIGUOUS_INTRABAR: ["CLOSED"],
  CLOSED: [],
  CANCELLED: []
};

export function isValidShadowTransition(from: ShadowLifecycleState, to: ShadowLifecycleState): boolean {
  return VALID_SHADOW_TRANSITIONS[from].includes(to);
}

export type ShadowTransitionRecord = {
  fromState: ShadowLifecycleState | null;
  toState: ShadowLifecycleState;
  timestamp: number;
  trigger: string;
  candleRef: string;
  priceEvidence: number;
  calculationVersion: string;
};

export type ShadowOutcomeRecord = {
  status: ShadowOutcomeStatus;
  lifecycleState: ShadowLifecycleState;
  resolved: boolean;
  ambiguous: boolean;
  exitPrice: number | null;
  exitTime: number | null;
  holdingHours: number;
  maePct: number;
  mfePct: number;
  grossReturnPct: number | null;
  netReturnPct: number | null;
  realizedR: number | null;
  netR: number | null;
  costPct: number;
  transitions: ShadowTransitionRecord[];
};

function computeReturnPct(direction: Direction, entry: number, exit: number): number {
  return direction === "LONG" ? ((exit - entry) / entry) * 100 : ((entry - exit) / entry) * 100;
}

function computeR(direction: Direction, entry: number, stopLoss: number, exit: number): number | null {
  const risk = Math.abs(entry - stopLoss);
  if (risk <= 0) return null;
  const reward = direction === "LONG" ? exit - entry : entry - exit;
  return Number((reward / risk).toFixed(4));
}

function resolveFillPrice(direction: Direction, triggerPrice: number, barOpen: number, kind: "STOP" | "TARGET"): number {
  if (kind === "STOP") {
    if (direction === "LONG" && barOpen < triggerPrice) return barOpen;
    if (direction === "SHORT" && barOpen > triggerPrice) return barOpen;
    return triggerPrice;
  }
  if (direction === "LONG" && barOpen > triggerPrice) return barOpen;
  if (direction === "SHORT" && barOpen < triggerPrice) return barOpen;
  return triggerPrice;
}

function buildOutcome(params: {
  status: ShadowOutcomeStatus;
  lifecycleState: ShadowLifecycleState;
  resolved: boolean;
  ambiguous: boolean;
  exitPrice: number | null;
  exitTime: number | null;
  evaluatedAt: number;
  entry: number;
  stopLoss: number;
  direction: Direction;
  costPct: number;
  maePct: number;
  mfePct: number;
  transitions: ShadowTransitionRecord[];
  overrideGrossPct?: number | null;
}): ShadowOutcomeRecord {
  const gross =
    params.overrideGrossPct !== undefined
      ? params.overrideGrossPct
      : params.exitPrice !== null
        ? computeReturnPct(params.direction, params.entry, params.exitPrice)
        : null;
  const net = gross !== null ? Number((gross - params.costPct).toFixed(4)) : null;
  const riskPct = params.entry > 0 ? (Math.abs(params.entry - params.stopLoss) / params.entry) * 100 : 0;
  const realizedR =
    gross !== null && riskPct > 0
      ? Number((gross / riskPct).toFixed(4))
      : params.exitPrice !== null
        ? computeR(params.direction, params.entry, params.stopLoss, params.exitPrice)
        : null;
  const netR = net !== null && riskPct > 0 ? Number((net / riskPct).toFixed(4)) : null;
  const holdEnd = params.exitTime ?? params.evaluatedAt;
  return {
    status: params.status,
    lifecycleState: params.lifecycleState,
    resolved: params.resolved,
    ambiguous: params.ambiguous,
    exitPrice: params.exitPrice,
    exitTime: params.exitTime,
    holdingHours: Number((Math.max(0, holdEnd - params.evaluatedAt) / 3_600_000).toFixed(2)),
    maePct: Number(params.maePct.toFixed(4)),
    mfePct: Number(params.mfePct.toFixed(4)),
    grossReturnPct: gross !== null ? Number(gross.toFixed(4)) : null,
    netReturnPct: net,
    realizedR,
    netR,
    costPct: Number(params.costPct.toFixed(4)),
    transitions: params.transitions
  };
}

/**
 * Evaluates a hypothetical shadow signal chronologically over subsequent closed candles.
 * - Detects intrabar SL/TP collisions and resolves via lower-timeframe candles if complete,
 *   otherwise classifies as AMBIGUOUS_INTRABAR (never awarding target-first by default).
 * - Handles gap-through-stop and gap-through-target at bar open.
 * - Preserves append-only state transition history.
 */
export function evaluateShadowLifecycle(input: {
  direction: Direction;
  entry: number;
  stopLoss: number;
  targets: number[];
  evaluatedAt: number;
  expiresAt: number;
  subsequentCandles: Candle[];
  lowerTimeframeCandles?: Candle[];
  roundTripCostBps?: number;
  invalidationPrice?: number;
  tp1AllocationPct?: number;
  requireEntryTouch?: boolean;
}): ShadowOutcomeRecord {
  const closed = input.subsequentCandles
    .filter((c) => c.complete && c.closeTime > input.evaluatedAt)
    .sort((a, b) => a.openTime - b.openTime);

  const seenLtf = new Set<number>();
  const ltf = (input.lowerTimeframeCandles ?? [])
    .filter((c) => c.complete && c.closeTime > input.evaluatedAt)
    .sort((a, b) => a.openTime - b.openTime)
    .filter((c) => {
      if (seenLtf.has(c.openTime)) return false;
      seenLtf.add(c.openTime);
      return true;
    });

  const costPct = (input.roundTripCostBps ?? 10) / 100;
  const tp1 = input.targets[0];
  const tp2 = input.targets[1];
  const isLong = input.direction === "LONG";
  const tp1Alloc = tp2 !== undefined ? (input.tp1AllocationPct ?? 50) / 100 : 1;

  const transitions: ShadowTransitionRecord[] = [
    {
      fromState: null,
      toState: "DETECTED",
      timestamp: input.evaluatedAt,
      trigger: "strategy_setup_detected",
      candleRef: `t:${input.evaluatedAt}`,
      priceEvidence: input.entry,
      calculationVersion: SHADOW_CALCULATION_VERSION
    }
  ];

  let currentState: ShadowLifecycleState = "DETECTED";
  const pushState = (toState: ShadowLifecycleState, bar: Candle, trigger: string, priceEvidence: number) => {
    if (!isValidShadowTransition(currentState, toState)) return false;
    transitions.push({
      fromState: currentState,
      toState,
      timestamp: bar.closeTime,
      trigger,
      candleRef: `open:${bar.openTime}:close:${bar.closeTime}`,
      priceEvidence,
      calculationVersion: SHADOW_CALCULATION_VERSION
    });
    currentState = toState;
    return true;
  };

  if (!input.requireEntryTouch) {
    transitions.push({
      fromState: "DETECTED",
      toState: "ACTIVE",
      timestamp: input.evaluatedAt,
      trigger: "immediate_market_shadow_entry",
      candleRef: `t:${input.evaluatedAt}`,
      priceEvidence: input.entry,
      calculationVersion: SHADOW_CALCULATION_VERSION
    });
    currentState = "ACTIVE";
  }

  let maePct = 0;
  let mfePct = 0;
  let tp1HitTime: number | null = null;
  let tp1FillPrice: number | null = null;
  const seenBars = new Set<number>();

  const processBar = (bar: Candle, allowLtf: boolean): ShadowOutcomeRecord | null => {
    if (bar.closeTime > input.expiresAt) {
      if (tp1HitTime !== null && tp1FillPrice !== null) {
        const remFill = bar.close;
        const blendedGross =
          tp1Alloc * computeReturnPct(input.direction, input.entry, tp1FillPrice) +
          (1 - tp1Alloc) * computeReturnPct(input.direction, input.entry, remFill);
        pushState("EXPIRED", bar, "signal_expired_after_tp1", remFill);
        pushState("CLOSED", bar, "closed_on_expiry_after_tp1", remFill);
        return buildOutcome({
          status: "TARGET_1_HIT",
          lifecycleState: "CLOSED",
          resolved: true,
          ambiguous: false,
          exitPrice: tp1FillPrice,
          exitTime: tp1HitTime,
          evaluatedAt: input.evaluatedAt,
          entry: input.entry,
          stopLoss: input.stopLoss,
          direction: input.direction,
          costPct,
          maePct,
          mfePct,
          transitions,
          overrideGrossPct: blendedGross
        });
      }
      pushState("EXPIRED", bar, "max_signal_age_exceeded", bar.close);
      pushState("CLOSED", bar, "closed_on_expiry", bar.close);
      return buildOutcome({
        status: "EXPIRED",
        lifecycleState: "CLOSED",
        resolved: true,
        ambiguous: false,
        exitPrice: bar.close,
        exitTime: bar.closeTime,
        evaluatedAt: input.evaluatedAt,
        entry: input.entry,
        stopLoss: input.stopLoss,
        direction: input.direction,
        costPct,
        maePct,
        mfePct,
        transitions
      });
    }

    if (currentState === "DETECTED" || currentState === "PENDING_CONFIRMATION") {
      if (input.invalidationPrice !== undefined) {
        const preInvalid = isLong ? bar.close < input.invalidationPrice : bar.close > input.invalidationPrice;
        if (preInvalid) {
          pushState("INVALIDATED", bar, "invalidated_before_entry", bar.close);
          pushState("CLOSED", bar, "closed_on_pre_entry_invalidation", bar.close);
          return buildOutcome({
            status: "INVALIDATED",
            lifecycleState: "CLOSED",
            resolved: true,
            ambiguous: false,
            exitPrice: bar.close,
            exitTime: bar.closeTime,
            evaluatedAt: input.evaluatedAt,
            entry: input.entry,
            stopLoss: input.stopLoss,
            direction: input.direction,
            costPct: 0,
            maePct: 0,
            mfePct: 0,
            transitions,
            overrideGrossPct: 0
          });
        }
      }
      const entryTouched = isLong ? bar.low <= input.entry : bar.high >= input.entry;
      if (!entryTouched) return null;
      pushState("ACTIVE", bar, "entry_level_touched", input.entry);
    }

    maePct = Math.max(maePct, Math.max(0, ((isLong ? input.entry - bar.low : bar.high - input.entry) / input.entry) * 100));
    mfePct = Math.max(mfePct, Math.max(0, ((isLong ? bar.high - input.entry : input.entry - bar.low) / input.entry) * 100));

    const stopHit = isLong ? bar.low <= input.stopLoss : bar.high >= input.stopLoss;
    const tp2Hit = tp2 !== undefined && (isLong ? bar.high >= tp2 : bar.low <= tp2);
    const tp1Hit = tp1 !== undefined && (isLong ? bar.high >= tp1 : bar.low <= tp1);
    const anyTargetHit = tp2Hit || (tp1Hit && tp1HitTime === null);

    // Ambiguous intrabar collision: both stop and target touched on the same OHLC bar
    if (stopHit && anyTargetHit) {
      if (allowLtf) {
        const subBars = ltf.filter((c) => c.openTime >= bar.openTime && c.closeTime <= bar.closeTime);
        if (subBars.length >= 2) {
          const snapTp1HitTime = tp1HitTime;
          const snapTp1FillPrice = tp1FillPrice;
          const snapTransitionsLen = transitions.length;
          for (const sb of subBars) {
            const subRes = processBar(sb, false);
            if (subRes) return subRes;
          }
          tp1HitTime = snapTp1HitTime;
          tp1FillPrice = snapTp1FillPrice;
          transitions.length = snapTransitionsLen;
        }
      }
      pushState("AMBIGUOUS_INTRABAR", bar, "stop_and_target_touched_same_candle", bar.close);
      pushState("CLOSED", bar, "closed_ambiguous_intrabar", bar.close);
      return buildOutcome({
        status: "AMBIGUOUS_INTRABAR",
        lifecycleState: "CLOSED",
        resolved: false,
        ambiguous: true,
        exitPrice: null,
        exitTime: bar.closeTime,
        evaluatedAt: input.evaluatedAt,
        entry: input.entry,
        stopLoss: input.stopLoss,
        direction: input.direction,
        costPct,
        maePct,
        mfePct,
        transitions,
        overrideGrossPct: null
      });
    }

    if (stopHit) {
      const stopFill = resolveFillPrice(input.direction, input.stopLoss, bar.open, "STOP");
      if (tp1HitTime !== null && tp1FillPrice !== null) {
        const blendedGross =
          tp1Alloc * computeReturnPct(input.direction, input.entry, tp1FillPrice) +
          (1 - tp1Alloc) * computeReturnPct(input.direction, input.entry, stopFill);
        pushState("STOP_LOSS_HIT", bar, "remaining_position_stopped_after_tp1", stopFill);
        pushState("CLOSED", bar, "closed_after_tp1_and_stop", stopFill);
        return buildOutcome({
          status: "TARGET_1_HIT",
          lifecycleState: "CLOSED",
          resolved: true,
          ambiguous: false,
          exitPrice: tp1FillPrice,
          exitTime: tp1HitTime,
          evaluatedAt: input.evaluatedAt,
          entry: input.entry,
          stopLoss: input.stopLoss,
          direction: input.direction,
          costPct,
          maePct,
          mfePct,
          transitions,
          overrideGrossPct: blendedGross
        });
      }
      pushState("STOP_LOSS_HIT", bar, bar.open !== stopFill ? "stop_loss_touched" : "gap_through_stop_loss", stopFill);
      pushState("CLOSED", bar, "closed_on_stop_loss", stopFill);
      return buildOutcome({
        status: "STOP_LOSS_HIT",
        lifecycleState: "CLOSED",
        resolved: true,
        ambiguous: false,
        exitPrice: stopFill,
        exitTime: bar.closeTime,
        evaluatedAt: input.evaluatedAt,
        entry: input.entry,
        stopLoss: input.stopLoss,
        direction: input.direction,
        costPct,
        maePct,
        mfePct,
        transitions
      });
    }

    if (tp2Hit && tp2 !== undefined) {
      const tp2Fill = resolveFillPrice(input.direction, tp2, bar.open, "TARGET");
      if (tp1HitTime === null && tp1 !== undefined) {
        const tp1Fill = resolveFillPrice(input.direction, tp1, bar.open, "TARGET");
        pushState("TARGET_1_HIT", bar, "target_1_touched", tp1Fill);
        tp1FillPrice = tp1Fill;
      }
      const blendedGross =
        tp1FillPrice !== null
          ? tp1Alloc * computeReturnPct(input.direction, input.entry, tp1FillPrice) +
            (1 - tp1Alloc) * computeReturnPct(input.direction, input.entry, tp2Fill)
          : computeReturnPct(input.direction, input.entry, tp2Fill);
      pushState("TARGET_2_HIT", bar, "target_2_touched", tp2Fill);
      pushState("CLOSED", bar, "closed_on_target_2", tp2Fill);
      return buildOutcome({
        status: "TARGET_2_HIT",
        lifecycleState: "CLOSED",
        resolved: true,
        ambiguous: false,
        exitPrice: tp2Fill,
        exitTime: bar.closeTime,
        evaluatedAt: input.evaluatedAt,
        entry: input.entry,
        stopLoss: input.stopLoss,
        direction: input.direction,
        costPct,
        maePct,
        mfePct,
        transitions,
        overrideGrossPct: blendedGross
      });
    }

    if (tp1Hit && tp1 !== undefined && tp1HitTime === null) {
      const tp1Fill = resolveFillPrice(input.direction, tp1, bar.open, "TARGET");
      pushState("TARGET_1_HIT", bar, "target_1_touched", tp1Fill);
      tp1HitTime = bar.closeTime;
      tp1FillPrice = tp1Fill;
      if (tp2 === undefined) {
        pushState("CLOSED", bar, "closed_on_single_target", tp1Fill);
        return buildOutcome({
          status: "TARGET_1_HIT",
          lifecycleState: "CLOSED",
          resolved: true,
          ambiguous: false,
          exitPrice: tp1Fill,
          exitTime: bar.closeTime,
          evaluatedAt: input.evaluatedAt,
          entry: input.entry,
          stopLoss: input.stopLoss,
          direction: input.direction,
          costPct,
          maePct,
          mfePct,
          transitions
        });
      }
    }

    if (input.invalidationPrice !== undefined && tp1HitTime === null) {
      const invalidated = isLong ? bar.close < input.invalidationPrice : bar.close > input.invalidationPrice;
      if (invalidated) {
        pushState("INVALIDATED", bar, "structural_invalidation_breached", bar.close);
        pushState("CLOSED", bar, "closed_on_invalidation", bar.close);
        return buildOutcome({
          status: "INVALIDATED",
          lifecycleState: "CLOSED",
          resolved: true,
          ambiguous: false,
          exitPrice: bar.close,
          exitTime: bar.closeTime,
          evaluatedAt: input.evaluatedAt,
          entry: input.entry,
          stopLoss: input.stopLoss,
          direction: input.direction,
          costPct,
          maePct,
          mfePct,
          transitions
        });
      }
    }
    return null;
  };

  for (const bar of closed) {
    if (seenBars.has(bar.openTime)) continue;
    seenBars.add(bar.openTime);
    const done = processBar(bar, true);
    if (done) return done;
  }

  if (tp1HitTime !== null && tp1FillPrice !== null) {
    const partialStillOpen = tp2 !== undefined && tp1Alloc > 0 && tp1Alloc < 1;
    return buildOutcome({
      status: "TARGET_1_HIT",
      lifecycleState: "TARGET_1_HIT",
      resolved: !partialStillOpen,
      ambiguous: false,
      exitPrice: tp1FillPrice,
      exitTime: tp1HitTime,
      evaluatedAt: input.evaluatedAt,
      entry: input.entry,
      stopLoss: input.stopLoss,
      direction: input.direction,
      costPct,
      maePct,
      mfePct,
      transitions,
      ...(partialStillOpen ? { overrideGrossPct: null } : {})
    });
  }

  return buildOutcome({
    status: "PENDING",
    lifecycleState: currentState,
    resolved: false,
    ambiguous: false,
    exitPrice: null,
    exitTime: closed.at(-1)?.closeTime ?? null,
    evaluatedAt: input.evaluatedAt,
    entry: input.entry,
    stopLoss: input.stopLoss,
    direction: input.direction,
    costPct,
    maePct,
    mfePct,
    transitions,
    overrideGrossPct: null
  });
}

/**
 * Backward-compatible wrapper preserving the existing conservative SL-first signature
 * while using the full lifecycle engine underneath.
 */
export function trackShadowSignalOutcome(input: {
  direction: Direction;
  entry: number;
  stopLoss: number;
  targets: number[];
  evaluatedAt: number;
  expiresAt: number;
  subsequentCandles: Candle[];
  roundTripCostBps?: number;
  invalidationPrice?: number;
}): ShadowOutcomeRecord {
  return evaluateShadowLifecycle({
    ...input,
    tp1AllocationPct: 0
  });
}
