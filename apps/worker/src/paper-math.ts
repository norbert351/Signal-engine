export function returnAfterCosts(direction: string, entry: number, exit: number, costBps: number, entryTime: Date, exitTime: Date, fundingBps: number, market: string): number {
  const hours = Math.max(0, (exitTime.getTime() - entryTime.getTime()) / 3_600_000);
  const fundingCost = market === "crypto_perpetual" ? fundingBps * (hours / 8) * (direction === "LONG" ? 1 : -1) : 0;
  const gross = direction === "LONG" ? (exit - entry) / entry : (entry - exit) / entry;
  return gross - costBps / 10_000 - fundingCost / 10_000;
}

export type IntrabarBar = { high: number; low: number; closeTime: Date };
export type PaperBarOrderResolution =
  | { outcome: "NEITHER" }
  | { outcome: "STOP_FIRST"; resolvedByLtf: boolean }
  | { outcome: "TARGET_FIRST"; resolvedByLtf: boolean }
  | { outcome: "AMBIGUOUS" };

/**
 * Resolves whether stop-loss or target was reached first on a candle.
 * If both are touched on the same bar, consults lower-timeframe candles if available;
 * otherwise returns AMBIGUOUS instead of assuming an arbitrary intrabar order.
 */
export function resolvePaperBarOrder(input: {
  direction: string;
  barHigh: number;
  barLow: number;
  stopLoss: number;
  targetPrice?: number;
  ltfBars?: IntrabarBar[];
}): PaperBarOrderResolution {
  const long = input.direction === "LONG";
  const stopHit = long ? input.barLow <= input.stopLoss : input.barHigh >= input.stopLoss;
  const targetHit =
    input.targetPrice !== undefined &&
    (long ? input.barHigh >= input.targetPrice : input.barLow <= input.targetPrice);

  if (!stopHit && !targetHit) return { outcome: "NEITHER" };
  if (stopHit && !targetHit) return { outcome: "STOP_FIRST", resolvedByLtf: false };
  if (!stopHit && targetHit) return { outcome: "TARGET_FIRST", resolvedByLtf: false };

  // Both stop and target were touched within this candle; check LTF candles in chronological order
  for (const ltf of input.ltfBars ?? []) {
    const ltfStop = long ? ltf.low <= input.stopLoss : ltf.high >= input.stopLoss;
    const ltfTarget =
      input.targetPrice !== undefined &&
      (long ? ltf.high >= input.targetPrice : ltf.low <= input.targetPrice);
    if (ltfStop && ltfTarget) return { outcome: "AMBIGUOUS" };
    if (ltfStop) return { outcome: "STOP_FIRST", resolvedByLtf: true };
    if (ltfTarget) return { outcome: "TARGET_FIRST", resolvedByLtf: true };
  }

  return { outcome: "AMBIGUOUS" };
}
