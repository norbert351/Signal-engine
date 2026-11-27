import { rewardRisk, type Direction } from "./index.js";

export type RiskPolicy = {
  minimumRewardRisk: number;
  maximumStopDistancePct: number;
  maxTargets: number;
};

export function validateRisk(
  direction: Direction,
  entry: number,
  stop: number,
  targets: number[],
  policy: RiskPolicy
): { valid: boolean; reasons: string[]; rewardRisk: number[] } {
  const reasons: string[] = [];
  if (!Number.isFinite(entry) || entry <= 0) reasons.push("Entry must be positive and finite");
  if (!Number.isFinite(stop) || stop <= 0) reasons.push("Stop must be positive and finite");
  const stopPct = (Math.abs(entry - stop) / entry) * 100;
  if (stopPct > policy.maximumStopDistancePct) reasons.push("Stop distance exceeds policy");
  if (targets.length === 0 || targets.length > policy.maxTargets) reasons.push("Target count outside policy");
  const ratios: number[] = [];
  for (const t of targets) {
    try {
      const rr = rewardRisk(direction, entry, stop, t);
      ratios.push(rr);
      if (rr < policy.minimumRewardRisk - 1e-9) reasons.push("Target below minimum reward/risk");
    } catch {
      reasons.push("Target is on the invalid side of entry");
    }
  }
  return { valid: reasons.length === 0, reasons, rewardRisk: ratios };
}

export type SignalRiskAssessment = {
  valid: boolean;
  reasons: string[];
  grossRewardRisk: number[];
  costedRewardRisk: number[];
  stopDistancePct: number;
  estimatedRoundTripCostPct: number;
  liquidityWarnings: string[];
  volatilityWarnings: string[];
  eventWarnings: string[];
  crossMarketWarnings: string[];
  hypotheticalOverlapWarnings: string[];
  actualUserAccountExposureKnown: false;
};

export function assessSignalRisk(input: {
  direction: Direction;
  entry: number;
  stopLoss: number;
  targets: number[];
  policy: RiskPolicy;
  timeframe?: string;
  market?: "crypto_perpetual" | "forex";
  dataQualityState?: string;
  feeBpsPerSide?: number;
  spreadBps?: number;
  slippageBps?: number;
  fundingBpsPer8h?: number;
  expectedHoldHours?: number;
  atrPct?: number | null;
  eventRiskLevel?: string;
  crossMarketWarnings?: string[];
  hypotheticalOverlapWarnings?: string[];
}): SignalRiskAssessment {
  const base = validateRisk(input.direction, input.entry, input.stopLoss, input.targets, input.policy);
  const reasons = [...base.reasons];
  const liquidityWarnings: string[] = [];
  const volatilityWarnings: string[] = [];
  const eventWarnings: string[] = [];

  if (input.dataQualityState && ["STALE", "INVALID", "UNAVAILABLE"].includes(input.dataQualityState)) {
    reasons.push(`Data quality is ${input.dataQualityState}`);
  }

  const DEFAULT_HOLD_HOURS: Record<string, number> = {
    "1m": 0.5,
    "5m": 1.5,
    "15m": 4,
    "1h": 12,
    "4h": 36,
    "1d": 96
  };
  const feeBps = input.feeBpsPerSide ?? (input.market === "forex" ? 1 : 5);
  const spreadBps = input.spreadBps ?? 2;
  const slippageBps = input.slippageBps ?? (input.market === "forex" ? 1 : 3);
  const fundingBps = input.fundingBpsPer8h ?? (input.market === "forex" ? 0 : 1);
  const holdHours = input.expectedHoldHours ?? (input.timeframe ? (DEFAULT_HOLD_HOURS[input.timeframe] ?? 16) : 16);
  const roundTripBps = feeBps * 2 + spreadBps + slippageBps * 2 + fundingBps * (holdHours / 8);
  const costFrac = roundTripBps / 10_000;

  const stopDistFrac = input.entry > 0 ? Math.abs(input.entry - input.stopLoss) / input.entry : 0;
  const costedRewardRisk = input.targets.map((t) => {
    const rawRewardFrac =
      input.entry > 0
        ? input.direction === "LONG"
          ? (t - input.entry) / input.entry
          : (input.entry - t) / input.entry
        : 0;
    const netReward = rawRewardFrac - costFrac;
    const netRisk = stopDistFrac + costFrac;
    if (netRisk <= 0 || netReward <= 0) return 0;
    return Number((netReward / netRisk).toFixed(4));
  });

  if (costedRewardRisk.length > 0 && costedRewardRisk[0]! < input.policy.minimumRewardRisk * 0.85 - 1e-9) {
    reasons.push(`Costed R:R (${costedRewardRisk[0]}) eroded below minimum realistic threshold`);
  }

  if (input.atrPct !== null && input.atrPct !== undefined) {
    if (input.atrPct > 3.0) volatilityWarnings.push(`Elevated ATR% (${input.atrPct.toFixed(2)}%)`);
    if (input.atrPct < 0.15) liquidityWarnings.push(`Very low ATR% (${input.atrPct.toFixed(2)}%); cost drag elevated`);
  }
  if (input.eventRiskLevel === "elevated" || input.eventRiskLevel === "extreme") {
    eventWarnings.push(`Event risk level is ${input.eventRiskLevel}`);
  }

  return {
    valid: reasons.length === 0,
    reasons,
    grossRewardRisk: base.rewardRisk.map((r) => Number(r.toFixed(4))),
    costedRewardRisk,
    stopDistancePct: Number((stopDistFrac * 100).toFixed(4)),
    estimatedRoundTripCostPct: Number((costFrac * 100).toFixed(4)),
    liquidityWarnings,
    volatilityWarnings,
    eventWarnings,
    crossMarketWarnings: input.crossMarketWarnings ?? [],
    hypotheticalOverlapWarnings: input.hypotheticalOverlapWarnings ?? [],
    actualUserAccountExposureKnown: false
  };
}
