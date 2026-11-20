import type { Candle, Direction } from "./index.js";

export type ShadowOutcomeStatus =
  | "PENDING"
  | "TARGET_1_HIT"
  | "TARGET_2_HIT"
  | "STOP_LOSS_HIT"
  | "EXPIRED"
  | "INVALIDATED";

export type ShadowOutcomeRecord = {
  status: ShadowOutcomeStatus;
  resolved: boolean;
  exitPrice: number | null;
  exitTime: number | null;
  holdingHours: number;
  maePct: number;
  mfePct: number;
  grossReturnPct: number | null;
  netReturnPct: number | null;
};

function buildOutcome(
  status: ShadowOutcomeStatus,
  exitPrice: number,
  exitTime: number,
  evaluatedAt: number,
  entry: number,
  direction: Direction,
  costPct: number,
  maePct: number,
  mfePct: number
): ShadowOutcomeRecord {
  const gross =
    direction === "LONG"
      ? ((exitPrice - entry) / entry) * 100
      : ((entry - exitPrice) / entry) * 100;
  return {
    status,
    resolved: true,
    exitPrice,
    exitTime,
    holdingHours: Number(((exitTime - evaluatedAt) / 3_600_000).toFixed(2)),
    maePct: Number(maePct.toFixed(4)),
    mfePct: Number(mfePct.toFixed(4)),
    grossReturnPct: Number(gross.toFixed(4)),
    netReturnPct: Number((gross - costPct).toFixed(4))
  };
}

/**
 * Tracks a hypothetical shadow signal chronologically over subsequent closed candles.
 * Supports multi-bar TP1 -> TP2 progression, structural invalidation, and conservative SL tie-breaking.
 * Unresolved signals remain `resolved: false` and are excluded from completed trade statistics.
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
  const closed = input.subsequentCandles
    .filter((c) => c.complete && c.closeTime > input.evaluatedAt)
    .sort((a, b) => a.openTime - b.openTime);

  const costPct = (input.roundTripCostBps ?? 10) / 100;
  const tp1 = input.targets[0];
  const tp2 = input.targets[1];
  const isLong = input.direction === "LONG";

  let maePct = 0;
  let mfePct = 0;
  let tp1HitTime: number | null = null;

  for (const bar of closed) {
    if (bar.closeTime > input.expiresAt) {
      if (tp1HitTime !== null && tp1 !== undefined) {
        return buildOutcome("TARGET_1_HIT", tp1, tp1HitTime, input.evaluatedAt, input.entry, input.direction, costPct, maePct, mfePct);
      }
      return buildOutcome("EXPIRED", bar.close, bar.closeTime, input.evaluatedAt, input.entry, input.direction, costPct, maePct, mfePct);
    }

    maePct = Math.max(
      maePct,
      Math.max(0, ((isLong ? input.entry - bar.low : bar.high - input.entry) / input.entry) * 100)
    );
    mfePct = Math.max(
      mfePct,
      Math.max(0, ((isLong ? bar.high - input.entry : input.entry - bar.low) / input.entry) * 100)
    );

    const stopHit = isLong ? bar.low <= input.stopLoss : bar.high >= input.stopLoss;
    // Conservative intrabar tie-break: stop-loss checked before take-profit
    if (stopHit) {
      if (tp1HitTime !== null && tp1 !== undefined) {
        return buildOutcome("TARGET_1_HIT", tp1, tp1HitTime, input.evaluatedAt, input.entry, input.direction, costPct, maePct, mfePct);
      }
      return buildOutcome("STOP_LOSS_HIT", input.stopLoss, bar.closeTime, input.evaluatedAt, input.entry, input.direction, costPct, maePct, mfePct);
    }

    const tp2Hit = tp2 !== undefined && (isLong ? bar.high >= tp2 : bar.low <= tp2);
    if (tp2Hit && tp2 !== undefined) {
      return buildOutcome("TARGET_2_HIT", tp2, bar.closeTime, input.evaluatedAt, input.entry, input.direction, costPct, maePct, mfePct);
    }

    const tp1Hit = tp1 !== undefined && (isLong ? bar.high >= tp1 : bar.low <= tp1);
    if (tp1Hit && tp1 !== undefined) {
      if (tp2 === undefined) {
        return buildOutcome("TARGET_1_HIT", tp1, bar.closeTime, input.evaluatedAt, input.entry, input.direction, costPct, maePct, mfePct);
      }
      if (tp1HitTime === null) tp1HitTime = bar.closeTime;
    }

    if (input.invalidationPrice !== undefined && tp1HitTime === null) {
      const invalidated = isLong ? bar.close < input.invalidationPrice : bar.close > input.invalidationPrice;
      if (invalidated) {
        return buildOutcome("INVALIDATED", bar.close, bar.closeTime, input.evaluatedAt, input.entry, input.direction, costPct, maePct, mfePct);
      }
    }
  }

  if (tp1HitTime !== null && tp1 !== undefined) {
    return buildOutcome("TARGET_1_HIT", tp1, tp1HitTime, input.evaluatedAt, input.entry, input.direction, costPct, maePct, mfePct);
  }

  return {
    status: "PENDING",
    resolved: false,
    exitPrice: null,
    exitTime: null,
    holdingHours: closed.length ? Number(((closed.at(-1)!.closeTime - input.evaluatedAt) / 3_600_000).toFixed(2)) : 0,
    maePct: Number(maePct.toFixed(4)),
    mfePct: Number(mfePct.toFixed(4)),
    grossReturnPct: null,
    netReturnPct: null
  };
}
