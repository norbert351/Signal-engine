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

/**
 * Tracks a hypothetical shadow signal chronologically over subsequent closed candles.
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
}): ShadowOutcomeRecord {
  const closed = input.subsequentCandles
    .filter((c) => c.complete && c.closeTime > input.evaluatedAt)
    .sort((a, b) => a.openTime - b.openTime);

  const costPct = (input.roundTripCostBps ?? 10) / 100;
  const tp1 = input.targets[0];
  const tp2 = input.targets[1];
  let maePct = 0;
  let mfePct = 0;

  for (const bar of closed) {
    if (bar.closeTime > input.expiresAt) {
      const gross =
        input.direction === "LONG"
          ? ((bar.close - input.entry) / input.entry) * 100
          : ((input.entry - bar.close) / input.entry) * 100;
      return {
        status: "EXPIRED",
        resolved: true,
        exitPrice: bar.close,
        exitTime: bar.closeTime,
        holdingHours: Number(((bar.closeTime - input.evaluatedAt) / 3_600_000).toFixed(2)),
        maePct: Number(maePct.toFixed(4)),
        mfePct: Number(mfePct.toFixed(4)),
        grossReturnPct: Number(gross.toFixed(4)),
        netReturnPct: Number((gross - costPct).toFixed(4))
      };
    }

    if (input.direction === "LONG") {
      maePct = Math.max(maePct, Math.max(0, ((input.entry - bar.low) / input.entry) * 100));
      mfePct = Math.max(mfePct, Math.max(0, ((bar.high - input.entry) / input.entry) * 100));
      // Conservative intrabar tie-break: stop-loss checked before take-profit
      if (bar.low <= input.stopLoss) {
        const gross = ((input.stopLoss - input.entry) / input.entry) * 100;
        return {
          status: "STOP_LOSS_HIT",
          resolved: true,
          exitPrice: input.stopLoss,
          exitTime: bar.closeTime,
          holdingHours: Number(((bar.closeTime - input.evaluatedAt) / 3_600_000).toFixed(2)),
          maePct: Number(maePct.toFixed(4)),
          mfePct: Number(mfePct.toFixed(4)),
          grossReturnPct: Number(gross.toFixed(4)),
          netReturnPct: Number((gross - costPct).toFixed(4))
        };
      }
      if (tp2 !== undefined && bar.high >= tp2) {
        const gross = ((tp2 - input.entry) / input.entry) * 100;
        return {
          status: "TARGET_2_HIT",
          resolved: true,
          exitPrice: tp2,
          exitTime: bar.closeTime,
          holdingHours: Number(((bar.closeTime - input.evaluatedAt) / 3_600_000).toFixed(2)),
          maePct: Number(maePct.toFixed(4)),
          mfePct: Number(mfePct.toFixed(4)),
          grossReturnPct: Number(gross.toFixed(4)),
          netReturnPct: Number((gross - costPct).toFixed(4))
        };
      }
      if (tp1 !== undefined && bar.high >= tp1) {
        const gross = ((tp1 - input.entry) / input.entry) * 100;
        return {
          status: "TARGET_1_HIT",
          resolved: true,
          exitPrice: tp1,
          exitTime: bar.closeTime,
          holdingHours: Number(((bar.closeTime - input.evaluatedAt) / 3_600_000).toFixed(2)),
          maePct: Number(maePct.toFixed(4)),
          mfePct: Number(mfePct.toFixed(4)),
          grossReturnPct: Number(gross.toFixed(4)),
          netReturnPct: Number((gross - costPct).toFixed(4))
        };
      }
    } else {
      maePct = Math.max(maePct, Math.max(0, ((bar.high - input.entry) / input.entry) * 100));
      mfePct = Math.max(mfePct, Math.max(0, ((input.entry - bar.low) / input.entry) * 100));
      if (bar.high >= input.stopLoss) {
        const gross = ((input.entry - input.stopLoss) / input.entry) * 100;
        return {
          status: "STOP_LOSS_HIT",
          resolved: true,
          exitPrice: input.stopLoss,
          exitTime: bar.closeTime,
          holdingHours: Number(((bar.closeTime - input.evaluatedAt) / 3_600_000).toFixed(2)),
          maePct: Number(maePct.toFixed(4)),
          mfePct: Number(mfePct.toFixed(4)),
          grossReturnPct: Number(gross.toFixed(4)),
          netReturnPct: Number((gross - costPct).toFixed(4))
        };
      }
      if (tp2 !== undefined && bar.low <= tp2) {
        const gross = ((input.entry - tp2) / input.entry) * 100;
        return {
          status: "TARGET_2_HIT",
          resolved: true,
          exitPrice: tp2,
          exitTime: bar.closeTime,
          holdingHours: Number(((bar.closeTime - input.evaluatedAt) / 3_600_000).toFixed(2)),
          maePct: Number(maePct.toFixed(4)),
          mfePct: Number(mfePct.toFixed(4)),
          grossReturnPct: Number(gross.toFixed(4)),
          netReturnPct: Number((gross - costPct).toFixed(4))
        };
      }
      if (tp1 !== undefined && bar.low <= tp1) {
        const gross = ((input.entry - tp1) / input.entry) * 100;
        return {
          status: "TARGET_1_HIT",
          resolved: true,
          exitPrice: tp1,
          exitTime: bar.closeTime,
          holdingHours: Number(((bar.closeTime - input.evaluatedAt) / 3_600_000).toFixed(2)),
          maePct: Number(maePct.toFixed(4)),
          mfePct: Number(mfePct.toFixed(4)),
          grossReturnPct: Number(gross.toFixed(4)),
          netReturnPct: Number((gross - costPct).toFixed(4))
        };
      }
    }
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
