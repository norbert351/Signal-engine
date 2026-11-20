import type { Direction } from "./index.js";

export type CostModelSpec = {
  version: string;
  label: string;
  feeBpsPerSide: number;
  spreadBps: number;
  slippageBpsPerSide: number;
  fundingBpsPer8h: number;
  gapExtraSlippageBps: number;
  useLiquidityTierMultiplier: boolean;
};

export const COST_MODELS: Record<string, CostModelSpec> = {
  "cost-v0-zero": {
    version: "cost-v0-zero",
    label: "Zero-cost diagnostic baseline (0 bps)",
    feeBpsPerSide: 0,
    spreadBps: 0,
    slippageBpsPerSide: 0,
    fundingBpsPer8h: 0,
    gapExtraSlippageBps: 0,
    useLiquidityTierMultiplier: false
  },
  "cost-v1-10bps": {
    version: "cost-v1-10bps",
    label: "Optimistic 10 bps round-trip",
    feeBpsPerSide: 3.5,
    spreadBps: 1.0,
    slippageBpsPerSide: 1.0,
    fundingBpsPer8h: 0.0,
    gapExtraSlippageBps: 0.0,
    useLiquidityTierMultiplier: false
  },
  "cost-v2-20bps": {
    version: "cost-v2-20bps",
    label: "Realistic 20 bps round-trip",
    feeBpsPerSide: 5.0,
    spreadBps: 4.0,
    slippageBpsPerSide: 3.0,
    fundingBpsPer8h: 1.0,
    gapExtraSlippageBps: 2.0,
    useLiquidityTierMultiplier: false
  },
  "cost-v3-30bps": {
    version: "cost-v3-30bps",
    label: "Conservative 30 bps round-trip",
    feeBpsPerSide: 7.5,
    spreadBps: 5.0,
    slippageBpsPerSide: 5.0,
    fundingBpsPer8h: 1.5,
    gapExtraSlippageBps: 5.0,
    useLiquidityTierMultiplier: false
  },
  "cost-v4-50bps": {
    version: "cost-v4-50bps",
    label: "Stressed 50 bps round-trip",
    feeBpsPerSide: 10.0,
    spreadBps: 10.0,
    slippageBpsPerSide: 10.0,
    fundingBpsPer8h: 2.0,
    gapExtraSlippageBps: 10.0,
    useLiquidityTierMultiplier: false
  },
  "cost-v2-tiered": {
    version: "cost-v2-tiered",
    label: "Liquidity-tiered realistic cost model",
    feeBpsPerSide: 5.0,
    spreadBps: 4.0,
    slippageBpsPerSide: 3.0,
    fundingBpsPer8h: 1.0,
    gapExtraSlippageBps: 3.0,
    useLiquidityTierMultiplier: true
  }
};

export function getCostModel(version: string): CostModelSpec {
  const model = COST_MODELS[version];
  if (!model) {
    throw new Error(`Unknown cost model version: ${version}`);
  }
  return model;
}

export function liquidityTierForSymbol(symbol: string): { tier: "TIER_1" | "TIER_2" | "TIER_3"; multiplier: number } {
  const s = symbol.toUpperCase();
  if (s === "BTCUSDT" || s === "ETHUSDT") {
    return { tier: "TIER_1", multiplier: 1.0 };
  }
  if (["SOLUSDT", "BNBUSDT", "XRPUSDT", "ADAUSDT", "DOGEUSDT", "AVAXUSDT", "LINKUSDT", "LTCUSDT", "BCHUSDT"].includes(s)) {
    return { tier: "TIER_2", multiplier: 1.25 };
  }
  return { tier: "TIER_3", multiplier: 1.5 };
}

export type TradeCostBreakdown = {
  costModelVersion: string;
  liquidityTier: "TIER_1" | "TIER_2" | "TIER_3";
  tierMultiplier: number;
  feePct: number;
  spreadPct: number;
  slippagePct: number;
  fundingPct: number;
  totalCostPct: number;
};

export function computeTradeCostBreakdown(input: {
  costModel: CostModelSpec;
  symbol?: string;
  direction: Direction;
  holdingHours: number;
  isGapExit?: boolean;
  market?: string;
}): TradeCostBreakdown {
  const { tier, multiplier } = input.symbol ? liquidityTierForSymbol(input.symbol) : { tier: "TIER_1" as const, multiplier: 1.0 };
  const mult = input.costModel.useLiquidityTierMultiplier ? multiplier : 1.0;

  const feeBps = input.costModel.feeBpsPerSide * 2;
  const spreadBps = input.costModel.spreadBps * mult;
  const slippageBps =
    input.costModel.slippageBpsPerSide * 2 * mult + (input.isGapExit ? input.costModel.gapExtraSlippageBps * mult : 0);

  const isPerp = (input.market ?? "crypto_perpetual") === "crypto_perpetual";
  const fundingSign = input.direction === "LONG" ? 1 : -1;
  const fundingBps = isPerp ? input.costModel.fundingBpsPer8h * (Math.max(0, input.holdingHours) / 8) * fundingSign : 0;

  const feePct = Number((feeBps / 100).toFixed(6));
  const spreadPct = Number((spreadBps / 100).toFixed(6));
  const slippagePct = Number((slippageBps / 100).toFixed(6));
  const fundingPct = Number((fundingBps / 100).toFixed(6));
  const totalCostPct = Number((feePct + spreadPct + slippagePct + fundingPct).toFixed(6));

  return {
    costModelVersion: input.costModel.version,
    liquidityTier: tier,
    tierMultiplier: mult,
    feePct,
    spreadPct,
    slippagePct,
    fundingPct,
    totalCostPct
  };
}
