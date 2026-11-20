import type { CanonicalMarketEventType } from "./market-events.js";
import { deterministicHexHash } from "./news-intelligence.js";
import { DEFAULT_REENTRY_POLICY, type ReentryPolicyConfig } from "./reentry-policy.js";

export type StrategyRegistryEntry = {
  strategyId: string;
  strategyVersion: number;
  configHash: string;
  enabled: boolean;
  approved: boolean;
  isResearchOnly: boolean;
  applicableInstruments: string[];
  applicableTimeframes: string[];
  requiredEventTypes: CanonicalMarketEventType[];
  requiredDataFields: string[];
  requiredIntelligenceContext: string[];
  riskConstraints: {
    minimumRewardRisk: number;
    maximumStopDistancePct: number;
    maxTargets: number;
  };
  reentryPolicy: ReentryPolicyConfig;
  validationVersion: string;
};

function hashConfig(obj: Record<string, unknown>): string {
  const sorted = Object.keys(obj)
    .sort()
    .reduce<Record<string, unknown>>((acc, k) => {
      acc[k] = obj[k];
      return acc;
    }, {});
  return deterministicHexHash(JSON.stringify(sorted)).slice(0, 24);
}

const DEFAULT_CRYPTO_TIMEFRAMES = ["15m", "1h", "4h", "1d"];
const DEFAULT_DATA_FIELDS = ["open", "high", "low", "close", "volume", "closeTime", "complete"];
const DEFAULT_INTEL_CONTEXT = ["mtf_structural_alignment", "market_regime", "data_quality_state"];
const DEFAULT_RISK = { minimumRewardRisk: 2, maximumStopDistancePct: 5, maxTargets: 2 };

export const CORE_STRATEGY_REGISTRY: Record<string, StrategyRegistryEntry> = {
  "ema-trend-pullback": {
    strategyId: "ema-trend-pullback",
    strategyVersion: 2,
    configHash: hashConfig({ strategyId: "ema-trend-pullback", version: 2, emaFast: 20, emaSlow: 50 }),
    enabled: false,
    approved: false,
    isResearchOnly: false,
    applicableInstruments: ["*"],
    applicableTimeframes: DEFAULT_CRYPTO_TIMEFRAMES,
    requiredEventTypes: ["TREND_TRANSITION", "BREAK_OF_STRUCTURE"],
    requiredDataFields: DEFAULT_DATA_FIELDS,
    requiredIntelligenceContext: DEFAULT_INTEL_CONTEXT,
    riskConstraints: DEFAULT_RISK,
    reentryPolicy: { ...DEFAULT_REENTRY_POLICY, minBarsBetweenSameDirection: 3 },
    validationVersion: "sig-pipe-v2"
  },
  "range-breakout-retest": {
    strategyId: "range-breakout-retest",
    strategyVersion: 2,
    configHash: hashConfig({ strategyId: "range-breakout-retest", version: 2, rangeLookback: 20 }),
    enabled: false,
    approved: false,
    isResearchOnly: false,
    applicableInstruments: ["*"],
    applicableTimeframes: DEFAULT_CRYPTO_TIMEFRAMES,
    requiredEventTypes: ["RANGE_BREAKOUT"],
    requiredDataFields: DEFAULT_DATA_FIELDS,
    requiredIntelligenceContext: DEFAULT_INTEL_CONTEXT,
    riskConstraints: DEFAULT_RISK,
    reentryPolicy: { ...DEFAULT_REENTRY_POLICY },
    validationVersion: "sig-pipe-v2"
  },
  "support-resistance-rejection": {
    strategyId: "support-resistance-rejection",
    strategyVersion: 2,
    configHash: hashConfig({ strategyId: "support-resistance-rejection", version: 2, srLookback: 120 }),
    enabled: false,
    approved: false,
    isResearchOnly: false,
    applicableInstruments: ["*"],
    applicableTimeframes: DEFAULT_CRYPTO_TIMEFRAMES,
    requiredEventTypes: ["SUPPORT_REJECTION", "RESISTANCE_REJECTION", "LIQUIDITY_SWEEP"],
    requiredDataFields: DEFAULT_DATA_FIELDS,
    requiredIntelligenceContext: DEFAULT_INTEL_CONTEXT,
    riskConstraints: DEFAULT_RISK,
    reentryPolicy: { ...DEFAULT_REENTRY_POLICY, minBarsBetweenSameDirection: 2 },
    validationVersion: "sig-pipe-v2"
  },
  "market-structure-continuation": {
    strategyId: "market-structure-continuation",
    strategyVersion: 2,
    configHash: hashConfig({ strategyId: "market-structure-continuation", version: 2, swingLeft: 2, swingRight: 2 }),
    enabled: false,
    approved: false,
    isResearchOnly: false,
    applicableInstruments: ["*"],
    applicableTimeframes: DEFAULT_CRYPTO_TIMEFRAMES,
    requiredEventTypes: ["BREAK_OF_STRUCTURE"],
    requiredDataFields: DEFAULT_DATA_FIELDS,
    requiredIntelligenceContext: DEFAULT_INTEL_CONTEXT,
    riskConstraints: DEFAULT_RISK,
    reentryPolicy: { ...DEFAULT_REENTRY_POLICY },
    validationVersion: "sig-pipe-v2"
  },
  "trend-reversal-momentum": {
    strategyId: "trend-reversal-momentum",
    strategyVersion: 2,
    configHash: hashConfig({ strategyId: "trend-reversal-momentum", version: 2, rsiPeriod: 14 }),
    enabled: false,
    approved: false,
    isResearchOnly: false,
    applicableInstruments: ["*"],
    applicableTimeframes: DEFAULT_CRYPTO_TIMEFRAMES,
    requiredEventTypes: ["CHANGE_OF_CHARACTER"],
    requiredDataFields: DEFAULT_DATA_FIELDS,
    requiredIntelligenceContext: DEFAULT_INTEL_CONTEXT,
    riskConstraints: DEFAULT_RISK,
    reentryPolicy: { ...DEFAULT_REENTRY_POLICY },
    validationVersion: "sig-pipe-v2"
  },
  "volatility-expansion-breakout": {
    strategyId: "volatility-expansion-breakout",
    strategyVersion: 2,
    configHash: hashConfig({ strategyId: "volatility-expansion-breakout", version: 2, volatilityExpansion: 1.5 }),
    enabled: false,
    approved: false,
    isResearchOnly: false,
    applicableInstruments: ["*"],
    applicableTimeframes: DEFAULT_CRYPTO_TIMEFRAMES,
    requiredEventTypes: ["VOLATILITY_EXPANSION"],
    requiredDataFields: DEFAULT_DATA_FIELDS,
    requiredIntelligenceContext: DEFAULT_INTEL_CONTEXT,
    riskConstraints: DEFAULT_RISK,
    reentryPolicy: { ...DEFAULT_REENTRY_POLICY },
    validationVersion: "sig-pipe-v2"
  }
};

export class StrategyEvaluationRegistry {
  private readonly entries = new Map<string, StrategyRegistryEntry>();

  constructor(initial: Record<string, StrategyRegistryEntry> = CORE_STRATEGY_REGISTRY) {
    for (const entry of Object.values(initial)) {
      this.entries.set(entry.strategyId, { ...entry, enabled: false, approved: false });
    }
  }

  registerResearchVariant(entry: StrategyRegistryEntry): StrategyRegistryEntry {
    // Research registration can never enable or approve a strategy for production
    const safeEntry: StrategyRegistryEntry = {
      ...entry,
      enabled: false,
      approved: false,
      isResearchOnly: true
    };
    this.entries.set(safeEntry.strategyId, safeEntry);
    return safeEntry;
  }

  get(strategyId: string): StrategyRegistryEntry | undefined {
    return this.entries.get(strategyId);
  }

  list(): StrategyRegistryEntry[] {
    return [...this.entries.values()];
  }

  assertCanPublish(strategyId: string): void {
    const entry = this.entries.get(strategyId);
    if (!entry) throw new Error(`Strategy ${strategyId} is not registered`);
    if (entry.isResearchOnly) throw new Error(`Research-only strategy ${strategyId} cannot be published`);
    if (!entry.approved || !entry.enabled) {
      throw new Error(`Unapproved or disabled strategy ${strategyId} cannot be published or activated`);
    }
  }
}
