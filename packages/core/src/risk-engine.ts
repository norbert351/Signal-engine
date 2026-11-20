import { computeTradeCostBreakdown, COST_MODELS, type CostModelSpec } from "./cost-model.js";
import type { Direction } from "./index.js";
import { deterministicHexHash } from "./news-intelligence.js";

export const RISK_MODEL_VERSION = "risk-engine-v1";

export type PositionSizingMode =
  | "FIXED_NOTIONAL"
  | "FIXED_RISK_PCT"
  | "VOLATILITY_ADJUSTED"
  | "EQUAL_RISK"
  | "CAPPED_EXPOSURE";

export type InstrumentPrecisionSpec = {
  symbol: string;
  priceTickSize: number;
  qtyStepSize: number;
  minQty: number;
  contractMultiplier: number;
  market: "crypto_perpetual" | "forex";
};

export type InitialRiskInput = {
  symbol: string;
  direction: Direction;
  entryPrice: number;
  stopLossPrice: number;
  targets: number[];
  atr?: number | null;
  priceTickSize?: number;
};

export type InitialRiskResult = {
  valid: boolean;
  reasons: string[];
  direction: Direction;
  entryPrice: number;
  stopLossPrice: number;
  priceRisk: number;
  stopDistancePct: number;
  initialR: number;
  rewardRiskRatios: number[];
  riskRelativeToAtr: number | null;
  riskInPriceTicks: number | null;
};

export function computeInitialRisk(input: InitialRiskInput): InitialRiskResult {
  const reasons: string[] = [];
  if (!Number.isFinite(input.entryPrice) || input.entryPrice <= 0) reasons.push("Entry price must be finite and positive");
  if (!Number.isFinite(input.stopLossPrice) || input.stopLossPrice <= 0) reasons.push("Stop-loss price must be finite and positive");

  const isLong = input.direction === "LONG";
  const priceRisk = isLong ? input.entryPrice - input.stopLossPrice : input.stopLossPrice - input.entryPrice;
  if (!Number.isFinite(priceRisk) || priceRisk <= 0) {
    reasons.push("Stop-loss must be strictly on the risk side of entry");
  }

  const stopDistancePct =
    input.entryPrice > 0 && Number.isFinite(priceRisk) && priceRisk > 0
      ? (priceRisk / input.entryPrice) * 100
      : 0;

  const rewardRiskRatios: number[] = [];
  if (!input.targets.length) {
    reasons.push("At least one target is required");
  } else {
    for (const t of input.targets) {
      if (!Number.isFinite(t) || t <= 0) {
        reasons.push("Target must be finite and positive");
        continue;
      }
      const reward = isLong ? t - input.entryPrice : input.entryPrice - t;
      if (reward <= 0) {
        reasons.push("Target must be on favorable side of entry");
      } else if (priceRisk > 0) {
        rewardRiskRatios.push(Number((reward / priceRisk).toFixed(4)));
      }
    }
  }

  const riskRelativeToAtr =
    input.atr !== undefined && input.atr !== null && Number.isFinite(input.atr) && input.atr > 0 && priceRisk > 0
      ? Number((priceRisk / input.atr).toFixed(4))
      : null;

  const riskInPriceTicks =
    input.priceTickSize !== undefined && Number.isFinite(input.priceTickSize) && input.priceTickSize > 0 && priceRisk > 0
      ? Number((priceRisk / input.priceTickSize).toFixed(2))
      : null;

  return {
    valid: reasons.length === 0,
    reasons,
    direction: input.direction,
    entryPrice: input.entryPrice,
    stopLossPrice: input.stopLossPrice,
    priceRisk: Number(Math.max(0, priceRisk).toFixed(8)),
    stopDistancePct: Number(stopDistancePct.toFixed(4)),
    initialR: 1,
    rewardRiskRatios,
    riskRelativeToAtr,
    riskInPriceTicks
  };
}

export type PositionSizingConfig = {
  mode: PositionSizingMode;
  hypotheticalCapital: number;
  riskPerTradePct: number;
  fixedNotional?: number;
  maxPositionNotionalPct: number;
  targetVolatilityPct?: number;
  costModel?: CostModelSpec;
  expectedHoldHours?: number;
};

export type PositionSizingResult = {
  valid: boolean;
  reasons: string[];
  warnings: string[];
  mode: PositionSizingMode;
  hypotheticalCapital: number;
  theoreticalRiskAmount: number;
  realizedRiskAmount: number;
  theoreticalQty: number;
  roundedQty: number;
  notionalValue: number;
  notionalPctOfCapital: number;
  estimatedRoundTripCostAmount: number;
  realizedRiskPctOfCapital: number;
  actualUserAccountExposureKnown: false;
};

function roundDownToStep(qty: number, step: number): number {
  if (!Number.isFinite(step) || step <= 0) return qty;
  return Math.floor(qty / step) * step;
}

export function computePositionSizing(input: {
  initialRisk: InitialRiskResult;
  precision: InstrumentPrecisionSpec;
  config: PositionSizingConfig;
  atrPct?: number | null;
}): PositionSizingResult {
  const { initialRisk, precision, config } = input;
  const reasons: string[] = [...initialRisk.reasons];
  const warnings: string[] = [];

  if (!Number.isFinite(config.hypotheticalCapital) || config.hypotheticalCapital <= 0) {
    reasons.push("Hypothetical capital must be positive");
  }
  if (!Number.isFinite(config.riskPerTradePct) || config.riskPerTradePct <= 0 || config.riskPerTradePct > 10) {
    reasons.push("Risk per trade % must be in (0, 10]");
  }
  if (reasons.length > 0) {
    return {
      valid: false,
      reasons,
      warnings,
      mode: config.mode,
      hypotheticalCapital: config.hypotheticalCapital,
      theoreticalRiskAmount: 0,
      realizedRiskAmount: 0,
      theoreticalQty: 0,
      roundedQty: 0,
      notionalValue: 0,
      notionalPctOfCapital: 0,
      estimatedRoundTripCostAmount: 0,
      realizedRiskPctOfCapital: 0,
      actualUserAccountExposureKnown: false
    };
  }

  const mult = precision.contractMultiplier > 0 ? precision.contractMultiplier : 1;
  const riskFrac = config.riskPerTradePct / 100;
  const theoreticalRiskAmount = config.hypotheticalCapital * riskFrac;
  const maxNotional = config.hypotheticalCapital * (config.maxPositionNotionalPct / 100);

  let rawNotional = 0;
  if (config.mode === "FIXED_NOTIONAL") {
    rawNotional = Math.min(config.fixedNotional ?? config.hypotheticalCapital * 0.1, maxNotional);
  } else if (config.mode === "VOLATILITY_ADJUSTED") {
    const targetVol = config.targetVolatilityPct ?? 2.0;
    const atrPct = input.atrPct && input.atrPct > 0 ? input.atrPct : initialRisk.stopDistancePct;
    const volScale = atrPct > 0 ? Math.min(2.0, Math.max(0.25, targetVol / atrPct)) : 1.0;
    const adjRiskAmount = theoreticalRiskAmount * volScale;
    const stopFrac = initialRisk.stopDistancePct / 100;
    rawNotional = stopFrac > 0 ? Math.min(adjRiskAmount / stopFrac, maxNotional) : 0;
  } else if (config.mode === "CAPPED_EXPOSURE") {
    const stopFrac = initialRisk.stopDistancePct / 100;
    rawNotional = stopFrac > 0 ? Math.min(theoreticalRiskAmount / stopFrac, maxNotional) : 0;
  } else {
    // FIXED_RISK_PCT or EQUAL_RISK
    const stopFrac = initialRisk.stopDistancePct / 100;
    rawNotional = stopFrac > 0 ? theoreticalRiskAmount / stopFrac : 0;
    if (rawNotional > maxNotional) {
      warnings.push(`Notional capped at ${config.maxPositionNotionalPct}% of hypothetical capital`);
      rawNotional = maxNotional;
    }
  }

  const theoreticalQty = rawNotional / (initialRisk.entryPrice * mult);
  const roundedQty = roundDownToStep(theoreticalQty, precision.qtyStepSize);

  if (roundedQty < precision.minQty) {
    reasons.push(`Rounded quantity (${roundedQty}) below minimum quantity (${precision.minQty})`);
  }

  const notionalValue = roundedQty * initialRisk.entryPrice * mult;
  const costModel = config.costModel ?? COST_MODELS["cost-v2-20bps"]!;
  const costBreakdown = computeTradeCostBreakdown({
    costModel,
    symbol: precision.symbol,
    direction: initialRisk.direction,
    holdingHours: config.expectedHoldHours ?? 16,
    market: precision.market
  });

  const estimatedRoundTripCostAmount = notionalValue * (costBreakdown.totalCostPct / 100);
  const priceRiskAmount = roundedQty * initialRisk.priceRisk * mult;
  const realizedRiskAmount = priceRiskAmount + estimatedRoundTripCostAmount;
  const realizedRiskPctOfCapital = (realizedRiskAmount / config.hypotheticalCapital) * 100;

  return {
    valid: reasons.length === 0,
    reasons,
    warnings,
    mode: config.mode,
    hypotheticalCapital: Number(config.hypotheticalCapital.toFixed(2)),
    theoreticalRiskAmount: Number(theoreticalRiskAmount.toFixed(4)),
    realizedRiskAmount: Number(realizedRiskAmount.toFixed(4)),
    theoreticalQty: Number(theoreticalQty.toFixed(8)),
    roundedQty: Number(roundedQty.toFixed(8)),
    notionalValue: Number(notionalValue.toFixed(4)),
    notionalPctOfCapital: Number(((notionalValue / config.hypotheticalCapital) * 100).toFixed(4)),
    estimatedRoundTripCostAmount: Number(estimatedRoundTripCostAmount.toFixed(4)),
    realizedRiskPctOfCapital: Number(realizedRiskPctOfCapital.toFixed(4)),
    actualUserAccountExposureKnown: false
  };
}

export type PortfolioRiskLimits = {
  maxRiskPerPositionPct: number;
  maxConcurrentPositions: number;
  maxSameSymbolExposurePct: number;
  maxDirectionalConcentrationPct: number;
  maxCorrelatedExposurePct: number;
  maxMarketWideExposurePct: number;
  maxPortfolioDrawdownPct: number;
};

export const DEFAULT_RESEARCH_RISK_LIMITS: PortfolioRiskLimits = {
  maxRiskPerPositionPct: 2.0,
  maxConcurrentPositions: 5,
  maxSameSymbolExposurePct: 30.0,
  maxDirectionalConcentrationPct: 60.0,
  maxCorrelatedExposurePct: 50.0,
  maxMarketWideExposurePct: 100.0,
  maxPortfolioDrawdownPct: 20.0
};

export type OpenHypotheticalPosition = {
  symbol: string;
  direction: Direction;
  notionalPctOfCapital: number;
  riskPctOfCapital: number;
  clusterId?: string;
};

export type PortfolioRiskLimitEvaluation = {
  allowed: boolean;
  rejections: string[];
  warnings: string[];
  metrics: {
    openPositions: number;
    sameSymbolExposurePct: number;
    directionalExposurePct: number;
    correlatedExposurePct: number;
    marketWideExposurePct: number;
    currentDrawdownPct: number;
  };
  actualUserAccountExposureKnown: false;
};

export function evaluatePortfolioRiskLimits(input: {
  candidate: OpenHypotheticalPosition;
  openPositions: OpenHypotheticalPosition[];
  currentDrawdownPct: number;
  limits?: PortfolioRiskLimits;
}): PortfolioRiskLimitEvaluation {
  const limits = input.limits ?? DEFAULT_RESEARCH_RISK_LIMITS;
  const rejections: string[] = [];
  const warnings: string[] = [];

  if (input.candidate.riskPctOfCapital > limits.maxRiskPerPositionPct) {
    rejections.push(`Position risk ${input.candidate.riskPctOfCapital.toFixed(2)}% > max ${limits.maxRiskPerPositionPct}%`);
  }
  if (input.openPositions.length >= limits.maxConcurrentPositions) {
    rejections.push(`Concurrent positions ${input.openPositions.length} >= max ${limits.maxConcurrentPositions}`);
  }
  if (input.currentDrawdownPct >= limits.maxPortfolioDrawdownPct) {
    rejections.push(`Portfolio drawdown ${input.currentDrawdownPct.toFixed(2)}% >= max ${limits.maxPortfolioDrawdownPct}%`);
  }

  const sameSymbolExposurePct =
    input.openPositions.filter((p) => p.symbol === input.candidate.symbol).reduce((s, p) => s + p.notionalPctOfCapital, 0) +
    input.candidate.notionalPctOfCapital;
  if (sameSymbolExposurePct > limits.maxSameSymbolExposurePct) {
    rejections.push(`Same-symbol exposure ${sameSymbolExposurePct.toFixed(2)}% > max ${limits.maxSameSymbolExposurePct}%`);
  }

  const directionalExposurePct =
    input.openPositions.filter((p) => p.direction === input.candidate.direction).reduce((s, p) => s + p.notionalPctOfCapital, 0) +
    input.candidate.notionalPctOfCapital;
  if (directionalExposurePct > limits.maxDirectionalConcentrationPct) {
    warnings.push(`Directional ${input.candidate.direction} exposure ${directionalExposurePct.toFixed(2)}% > ${limits.maxDirectionalConcentrationPct}%`);
  }

  const correlatedExposurePct =
    input.candidate.clusterId
      ? input.openPositions
          .filter((p) => p.clusterId === input.candidate.clusterId)
          .reduce((s, p) => s + p.notionalPctOfCapital, 0) + input.candidate.notionalPctOfCapital
      : input.candidate.notionalPctOfCapital;
  if (correlatedExposurePct > limits.maxCorrelatedExposurePct) {
    warnings.push(`Correlated cluster exposure ${correlatedExposurePct.toFixed(2)}% > ${limits.maxCorrelatedExposurePct}%`);
  }

  const marketWideExposurePct =
    input.openPositions.reduce((s, p) => s + p.notionalPctOfCapital, 0) + input.candidate.notionalPctOfCapital;
  if (marketWideExposurePct > limits.maxMarketWideExposurePct) {
    rejections.push(`Market-wide exposure ${marketWideExposurePct.toFixed(2)}% > max ${limits.maxMarketWideExposurePct}%`);
  }

  return {
    allowed: rejections.length === 0,
    rejections,
    warnings,
    metrics: {
      openPositions: input.openPositions.length,
      sameSymbolExposurePct: Number(sameSymbolExposurePct.toFixed(4)),
      directionalExposurePct: Number(directionalExposurePct.toFixed(4)),
      correlatedExposurePct: Number(correlatedExposurePct.toFixed(4)),
      marketWideExposurePct: Number(marketWideExposurePct.toFixed(4)),
      currentDrawdownPct: Number(input.currentDrawdownPct.toFixed(4))
    },
    actualUserAccountExposureKnown: false
  };
}

export type AuditableRiskAssessment = {
  riskModelVersion: string;
  configHash: string;
  calculatedAtIso: string;
  inputSnapshot: Record<string, unknown>;
  initialRisk: InitialRiskResult;
  positionSizing: PositionSizingResult;
  portfolioLimits: PortfolioRiskLimitEvaluation | null;
  valid: boolean;
  rejections: string[];
  warnings: string[];
  actualUserAccountExposureKnown: false;
};

export function computeConfigHash(config: Record<string, unknown>): string {
  const canonical = JSON.stringify(config, Object.keys(config).sort());
  return deterministicHexHash(canonical);
}

export function buildAuditableRiskAssessment(input: {
  initialRiskInput: InitialRiskInput;
  precision: InstrumentPrecisionSpec;
  sizingConfig: PositionSizingConfig;
  atrPct?: number | null;
  openPositions?: OpenHypotheticalPosition[];
  currentDrawdownPct?: number;
  limits?: PortfolioRiskLimits;
  calculatedAtIso?: string;
}): AuditableRiskAssessment {
  const initialRisk = computeInitialRisk(input.initialRiskInput);
  const positionSizing = computePositionSizing({
    initialRisk,
    precision: input.precision,
    config: input.sizingConfig,
    ...(input.atrPct !== undefined ? { atrPct: input.atrPct } : {})
  });
  const portfolioLimits = input.openPositions
    ? evaluatePortfolioRiskLimits({
        candidate: {
          symbol: input.initialRiskInput.symbol,
          direction: input.initialRiskInput.direction,
          notionalPctOfCapital: positionSizing.notionalPctOfCapital,
          riskPctOfCapital: positionSizing.realizedRiskPctOfCapital
        },
        openPositions: input.openPositions,
        currentDrawdownPct: input.currentDrawdownPct ?? 0,
        ...(input.limits !== undefined ? { limits: input.limits } : {})
      })
    : null;

  const rejections = [...initialRisk.reasons, ...positionSizing.reasons, ...(portfolioLimits?.rejections ?? [])];
  const warnings = [...positionSizing.warnings, ...(portfolioLimits?.warnings ?? [])];

  return {
    riskModelVersion: RISK_MODEL_VERSION,
    configHash: computeConfigHash({
      riskModelVersion: RISK_MODEL_VERSION,
      sizingConfig: input.sizingConfig,
      limits: input.limits ?? DEFAULT_RESEARCH_RISK_LIMITS
    }),
    calculatedAtIso: input.calculatedAtIso ?? new Date().toISOString(),
    inputSnapshot: {
      initialRiskInput: input.initialRiskInput,
      precision: input.precision,
      sizingConfig: input.sizingConfig
    },
    initialRisk,
    positionSizing,
    portfolioLimits,
    valid: rejections.length === 0,
    rejections,
    warnings,
    actualUserAccountExposureKnown: false
  };
}
