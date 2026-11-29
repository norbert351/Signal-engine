import { deterministicHexHash } from "./news-intelligence.js";
import type { Direction } from "./index.js";

export type CryptoKbFamily =
  | "MARKET_STRUCTURE_BOS_RETEST"
  | "LIQUIDITY_SWEEP_REVERSAL"
  | "ORDER_BLOCK_FVG_MITIGATION"
  | "CANDLESTICK_SR_CONFIRMATION"
  | "TREND_REVERSAL_MOMENTUM"
  | "EMA_PULLBACK_AND_EMP_DAY";

export type StopLossMethod = "STRUCTURE_ATR_BUFFER" | "ATR_MULTIPLE";

export type StrategyKnowledgeCitation = {
  sourceId: string;
  page: string;
  chunkKey: string;
};

export type CryptoKbStrategySpec = {
  strategyId: string;
  version: string;
  family: CryptoKbFamily;
  title: string;
  timeframe: "15m" | "1h" | "4h";
  htfTimeframe: "1h" | "4h" | "1d" | null;
  htfConfirmationRule: string;
  directionRules: Direction[];
  stopLossMethod: StopLossMethod;
  stopLossParams: {
    atrPeriod: number;
    atrMultiplier: number;
    minStopDistancePct: number;
    maxStopDistancePct: number;
  };
  takeProfitRules: {
    targetsR: [number, number, number];
    partialExitPcts: [number, number, number];
  };
  invalidation: string;
  cooldownBars: number;
  maxHoldingBars: number;
  regimeEligibility: string[];
  params: Record<string, number | string | boolean>;
  citations: StrategyKnowledgeCitation[];
  conflictResolutions: string[];
  specHash: string;
};

export type ConflictResolutionRecord = {
  conflictKey: string;
  chosenRule: string;
  rationale: string;
  affectedStrategies: string[];
};

export const MAX_PRE_REGISTERED_VARIANTS = 12 as const;

export const CRYPTO_KB_CONFLICT_RESOLUTIONS: readonly ConflictResolutionRecord[] = Object.freeze([
  {
    conflictKey: "CONFLICT-SESSION-FILTER-FX-VS-CRYPTO",
    chosenRule: "24/7 UTC-session logic (no FX London/NY killzone gating)",
    rationale:
      "Binance USD-M crypto perpetuals trade 24/7; restricting to 4-hour FX killzones removes valid Asian/weekend crypto liquidity.",
    affectedStrategies: ["ALL_12_VARIANTS"]
  },
  {
    conflictKey: "CONFLICT-STOCH-RSI-OB-OS",
    chosenRule: "Ignore Stoch RSI OB/OS (>80/<20) thresholds; use K/D crossover + VWAP + Pivot S/R (TA 2.pdf p.146)",
    rationale:
      "Follows EmperorBTC Strategy 1 explicitly without retail OB/OS gating, avoiding missed momentum continuations.",
    affectedStrategies: ["KB-EMP-DAY1-15M"]
  },
  {
    conflictKey: "CONFLICT-FIXED-PIP-VS-VOLATILITY-SL",
    chosenRule: "Reject Forex fixed-pip constants; use asset-native structural invalidation + ATR(14) normalization and compare STRUCTURE vs ATR stops",
    rationale:
      "10-pip constants are meaningless across BTC ($90k) vs DOGE ($0.15). Both structure-based (0.2-0.25*ATR buffer) and ATR-multiple (1.5*ATR) variants are pre-registered.",
    affectedStrategies: ["ALL_12_VARIANTS", "KB-SWEEP-BMS-1H-ATR"]
  },
  {
    conflictKey: "CONFLICT-OB-DEFINITION-SMC-VS-WADE",
    chosenRule: "Test both as separate pre-registered variants: direct Wade RTO vs SMC POI mitigation + LTF ChoCH confirmation",
    rationale:
      "Resolving empirically without post-hoc selection: direct RTO tests fill rate vs ChoCH confirmation tests false-signal reduction.",
    affectedStrategies: ["KB-OB-RTO-DIRECT-1H", "KB-OB-FVG-CHOCH-1H"]
  }
]);

function canonicalize(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(canonicalize);
  if (value && typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const key of Object.keys(value as Record<string, unknown>).sort()) {
      out[key] = canonicalize((value as Record<string, unknown>)[key]);
    }
    return out;
  }
  return value;
}

function freezeSpec(raw: Omit<CryptoKbStrategySpec, "specHash">): CryptoKbStrategySpec {
  const specHash = deterministicHexHash(JSON.stringify(canonicalize(raw))).slice(0, 16);
  return Object.freeze({ ...raw, specHash });
}

const DEFAULT_TP = {
  targetsR: [1.5, 2.0, 3.0] as [number, number, number],
  partialExitPcts: [50, 30, 20] as [number, number, number]
};

export const CRYPTO_KB_STRATEGY_SPECS: readonly CryptoKbStrategySpec[] = Object.freeze([
  // Family 1: Market-structure continuation / BOS-retest (Wade, SMC)
  freezeSpec({
    strategyId: "KB-MS-BOS-RETEST-1H",
    version: "1.0.0",
    family: "MARKET_STRUCTURE_BOS_RETEST",
    title: "Market Structure BOS + Pullback Retest (1h)",
    timeframe: "1h",
    htfTimeframe: "4h",
    htfConfirmationRule: "4h EMA(20) > EMA(50) for LONG, EMA(20) < EMA(50) for SHORT",
    directionRules: ["LONG", "SHORT"],
    stopLossMethod: "STRUCTURE_ATR_BUFFER",
    stopLossParams: { atrPeriod: 14, atrMultiplier: 0.25, minStopDistancePct: 0.4, maxStopDistancePct: 6.0 },
    takeProfitRules: DEFAULT_TP,
    invalidation: "Close beyond the recent confirmed HL (LONG) or LH (SHORT) +/- 0.25*ATR(14)",
    cooldownBars: 6,
    maxHoldingBars: 48,
    regimeEligibility: ["TREND_UP", "TREND_DOWN", "EXPANSION", "LOW_VOLATILITY", "NORMAL"],
    params: {
      swingLeft: 2,
      swingRight: 2,
      bosLookbackBars: 16,
      retestToleranceAtr: 0.5,
      htfEmaFast: 20,
      htfEmaSlow: 50
    },
    citations: [
      { sourceId: "wade-fx-setups", page: "pp. 5-25", chunkKey: "wade-fx-setups:p005" },
      { sourceId: "smart-money-concepts", page: "p. 18", chunkKey: "smart-money-concepts:p018" }
    ],
    conflictResolutions: ["CONFLICT-SESSION-FILTER-FX-VS-CRYPTO", "CONFLICT-FIXED-PIP-VS-VOLATILITY-SL"]
  }),
  freezeSpec({
    strategyId: "KB-MS-BOS-RETEST-4H",
    version: "1.0.0",
    family: "MARKET_STRUCTURE_BOS_RETEST",
    title: "Market Structure BOS + Pullback Retest (4h)",
    timeframe: "4h",
    htfTimeframe: "1d",
    htfConfirmationRule: "1d EMA(20) > EMA(50) for LONG, EMA(20) < EMA(50) for SHORT",
    directionRules: ["LONG", "SHORT"],
    stopLossMethod: "STRUCTURE_ATR_BUFFER",
    stopLossParams: { atrPeriod: 14, atrMultiplier: 0.25, minStopDistancePct: 0.8, maxStopDistancePct: 8.0 },
    takeProfitRules: DEFAULT_TP,
    invalidation: "Close beyond the recent confirmed HL (LONG) or LH (SHORT) +/- 0.25*ATR(14)",
    cooldownBars: 4,
    maxHoldingBars: 30,
    regimeEligibility: ["TREND_UP", "TREND_DOWN", "EXPANSION", "LOW_VOLATILITY", "NORMAL"],
    params: {
      swingLeft: 2,
      swingRight: 2,
      bosLookbackBars: 16,
      retestToleranceAtr: 0.5,
      htfEmaFast: 20,
      htfEmaSlow: 50
    },
    citations: [
      { sourceId: "wade-fx-setups", page: "pp. 5-25", chunkKey: "wade-fx-setups:p005" },
      { sourceId: "smart-money-concepts", page: "p. 18", chunkKey: "smart-money-concepts:p018" }
    ],
    conflictResolutions: ["CONFLICT-SESSION-FILTER-FX-VS-CRYPTO", "CONFLICT-FIXED-PIP-VS-VOLATILITY-SL"]
  }),

  // Family 2: Liquidity sweep + reversal (SMC, Wade-sweep)
  freezeSpec({
    strategyId: "KB-SWEEP-BMS-15M",
    version: "1.0.0",
    family: "LIQUIDITY_SWEEP_REVERSAL",
    title: "Liquidity Sweep + BMS Reversal (15m, Structure SL)",
    timeframe: "15m",
    htfTimeframe: "1h",
    htfConfirmationRule: "1h EMA(20) vs EMA(50) bias or neutral range",
    directionRules: ["LONG", "SHORT"],
    stopLossMethod: "STRUCTURE_ATR_BUFFER",
    stopLossParams: { atrPeriod: 14, atrMultiplier: 0.25, minStopDistancePct: 0.25, maxStopDistancePct: 4.5 },
    takeProfitRules: DEFAULT_TP,
    invalidation: "Price breaks beyond sweep wick extreme +/- 0.25*ATR(14)",
    cooldownBars: 8,
    maxHoldingBars: 48,
    regimeEligibility: ["RANGE", "VOLATILITY_EXPANSION", "TREND_UP", "TREND_DOWN", "NORMAL"],
    params: {
      swingLeft: 2,
      swingRight: 2,
      bmsWindow: 8
    },
    citations: [
      { sourceId: "wade-fx-setups", page: "pp. 46-78", chunkKey: "wade-fx-setups:p046" },
      { sourceId: "emperorbtc-stop-loss", page: "pp. 1-19", chunkKey: "emperorbtc-stop-loss:p001" }
    ],
    conflictResolutions: ["CONFLICT-SESSION-FILTER-FX-VS-CRYPTO", "CONFLICT-FIXED-PIP-VS-VOLATILITY-SL"]
  }),
  freezeSpec({
    strategyId: "KB-SWEEP-BMS-1H-ATR",
    version: "1.0.0",
    family: "LIQUIDITY_SWEEP_REVERSAL",
    title: "Liquidity Sweep + BMS Reversal (1h, 1.5*ATR SL)",
    timeframe: "1h",
    htfTimeframe: "4h",
    htfConfirmationRule: "4h EMA(20) vs EMA(50) bias or neutral range",
    directionRules: ["LONG", "SHORT"],
    stopLossMethod: "ATR_MULTIPLE",
    stopLossParams: { atrPeriod: 14, atrMultiplier: 1.5, minStopDistancePct: 0.4, maxStopDistancePct: 6.0 },
    takeProfitRules: DEFAULT_TP,
    invalidation: "Stop at entry -/+ 1.5*ATR(14) per ATR-normalized EmperorBTC variant",
    cooldownBars: 6,
    maxHoldingBars: 48,
    regimeEligibility: ["RANGE", "VOLATILITY_EXPANSION", "TREND_UP", "TREND_DOWN", "NORMAL"],
    params: {
      swingLeft: 2,
      swingRight: 2,
      bmsWindow: 8
    },
    citations: [
      { sourceId: "wade-fx-setups", page: "pp. 46-78", chunkKey: "wade-fx-setups:p046" },
      { sourceId: "emperorbtc-stop-loss", page: "pp. 1-19", chunkKey: "emperorbtc-stop-loss:p001" }
    ],
    conflictResolutions: ["CONFLICT-SESSION-FILTER-FX-VS-CRYPTO", "CONFLICT-FIXED-PIP-VS-VOLATILITY-SL"]
  }),

  // Family 3: Order-block / FVG mitigation (SMC vs Wade conflict resolution)
  freezeSpec({
    strategyId: "KB-OB-RTO-DIRECT-1H",
    version: "1.0.0",
    family: "ORDER_BLOCK_FVG_MITIGATION",
    title: "Wade Direct Return to Order Block + FVG (1h)",
    timeframe: "1h",
    htfTimeframe: "4h",
    htfConfirmationRule: "4h EMA(20) > EMA(50) for LONG, EMA(20) < EMA(50) for SHORT",
    directionRules: ["LONG", "SHORT"],
    stopLossMethod: "STRUCTURE_ATR_BUFFER",
    stopLossParams: { atrPeriod: 14, atrMultiplier: 0.25, minStopDistancePct: 0.4, maxStopDistancePct: 6.0 },
    takeProfitRules: DEFAULT_TP,
    invalidation: "Close beyond Order Block extreme +/- 0.25*ATR(14)",
    cooldownBars: 6,
    maxHoldingBars: 48,
    regimeEligibility: ["TREND_UP", "TREND_DOWN", "NORMAL"],
    params: {
      swingLeft: 2,
      swingRight: 2,
      obLookbackBars: 24,
      requireFvgOverlap: true,
      htfEmaFast: 20,
      htfEmaSlow: 50
    },
    citations: [
      { sourceId: "wade-fx-setups", page: "pp. 79-118", chunkKey: "wade-fx-setups:p079" }
    ],
    conflictResolutions: ["CONFLICT-OB-DEFINITION-SMC-VS-WADE", "CONFLICT-SESSION-FILTER-FX-VS-CRYPTO", "CONFLICT-FIXED-PIP-VS-VOLATILITY-SL"]
  }),
  freezeSpec({
    strategyId: "KB-OB-FVG-CHOCH-1H",
    version: "1.0.0",
    family: "ORDER_BLOCK_FVG_MITIGATION",
    title: "SMC FVG/OB Mitigation + LTF ChoCH Confirmation (1h)",
    timeframe: "1h",
    htfTimeframe: "4h",
    htfConfirmationRule: "4h EMA(20) > EMA(50) for LONG, EMA(20) < EMA(50) for SHORT",
    directionRules: ["LONG", "SHORT"],
    stopLossMethod: "STRUCTURE_ATR_BUFFER",
    stopLossParams: { atrPeriod: 14, atrMultiplier: 0.25, minStopDistancePct: 0.4, maxStopDistancePct: 6.0 },
    takeProfitRules: DEFAULT_TP,
    invalidation: "Close beyond mitigated OB/FVG zone extreme +/- 0.25*ATR(14)",
    cooldownBars: 6,
    maxHoldingBars: 48,
    regimeEligibility: ["TREND_UP", "TREND_DOWN", "NORMAL"],
    params: {
      swingLeft: 2,
      swingRight: 2,
      obLookbackBars: 24,
      chochWindowBars: 6,
      htfEmaFast: 20,
      htfEmaSlow: 50
    },
    citations: [
      { sourceId: "smart-money-concepts", page: "pp. 42-55", chunkKey: "smart-money-concepts:p042" }
    ],
    conflictResolutions: ["CONFLICT-OB-DEFINITION-SMC-VS-WADE", "CONFLICT-SESSION-FILTER-FX-VS-CRYPTO", "CONFLICT-FIXED-PIP-VS-VOLATILITY-SL"]
  }),

  // Family 4: Candlestick confirmation at S/R (Candlestick Bible)
  freezeSpec({
    strategyId: "KB-CTB-SR-PIN-1H",
    version: "1.0.0",
    family: "CANDLESTICK_SR_CONFIRMATION",
    title: "Candlestick Bible S/R + Trend + Pin Bar (1h)",
    timeframe: "1h",
    htfTimeframe: "4h",
    htfConfirmationRule: "4h EMA(20) > EMA(50) for LONG, EMA(20) < EMA(50) for SHORT",
    directionRules: ["LONG", "SHORT"],
    stopLossMethod: "STRUCTURE_ATR_BUFFER",
    stopLossParams: { atrPeriod: 14, atrMultiplier: 0.2, minStopDistancePct: 0.4, maxStopDistancePct: 6.0 },
    takeProfitRules: DEFAULT_TP,
    invalidation: "Close beyond pin bar wick extreme +/- 0.2*ATR(14)",
    cooldownBars: 6,
    maxHoldingBars: 48,
    regimeEligibility: ["TREND_UP", "TREND_DOWN", "NORMAL"],
    params: {
      emaFast: 20,
      emaSlow: 50,
      srLookback: 60,
      srTouchAtr: 0.5,
      pinWickRatio: 2.0,
      oppositeWickMaxRatio: 0.5
    },
    citations: [
      { sourceId: "candlestick-trading-bible", page: "pp. 10-120", chunkKey: "candlestick-trading-bible:p010" }
    ],
    conflictResolutions: ["CONFLICT-SESSION-FILTER-FX-VS-CRYPTO", "CONFLICT-FIXED-PIP-VS-VOLATILITY-SL"]
  }),
  freezeSpec({
    strategyId: "KB-CTB-SR-ENGULF-15M",
    version: "1.0.0",
    family: "CANDLESTICK_SR_CONFIRMATION",
    title: "Candlestick Bible S/R + Trend + Engulfing (15m)",
    timeframe: "15m",
    htfTimeframe: "1h",
    htfConfirmationRule: "1h EMA(20) > EMA(50) for LONG, EMA(20) < EMA(50) for SHORT",
    directionRules: ["LONG", "SHORT"],
    stopLossMethod: "STRUCTURE_ATR_BUFFER",
    stopLossParams: { atrPeriod: 14, atrMultiplier: 0.2, minStopDistancePct: 0.25, maxStopDistancePct: 4.5 },
    takeProfitRules: DEFAULT_TP,
    invalidation: "Close beyond engulfing candle extreme +/- 0.2*ATR(14)",
    cooldownBars: 8,
    maxHoldingBars: 48,
    regimeEligibility: ["TREND_UP", "TREND_DOWN", "NORMAL"],
    params: {
      emaFast: 20,
      emaSlow: 50,
      srLookback: 60,
      srTouchAtr: 0.5
    },
    citations: [
      { sourceId: "candlestick-trading-bible", page: "pp. 10-120", chunkKey: "candlestick-trading-bible:p010" }
    ],
    conflictResolutions: ["CONFLICT-SESSION-FILTER-FX-VS-CRYPTO", "CONFLICT-FIXED-PIP-VS-VOLATILITY-SL"]
  }),

  // Family 5: Trend reversal with momentum confirmation (Rayner)
  freezeSpec({
    strategyId: "KB-RAYNER-STAGE-REV-1H",
    version: "1.0.0",
    family: "TREND_REVERSAL_MOMENTUM",
    title: "Rayner HTF S/R + Stage 1/3 Accumulation/Distribution Breakout + RSI (1h)",
    timeframe: "1h",
    htfTimeframe: "4h",
    htfConfirmationRule: "Price within 0.75*ATR_4h of 4h major swing low (LONG) or swing high (SHORT)",
    directionRules: ["LONG", "SHORT"],
    stopLossMethod: "STRUCTURE_ATR_BUFFER",
    stopLossParams: { atrPeriod: 14, atrMultiplier: 0.25, minStopDistancePct: 0.4, maxStopDistancePct: 6.0 },
    takeProfitRules: DEFAULT_TP,
    invalidation: "Close back below Stage 1 base low (LONG) or above Stage 3 base high (SHORT) +/- 0.25*ATR(14)",
    cooldownBars: 8,
    maxHoldingBars: 72,
    regimeEligibility: ["RANGE", "TREND_UP", "TREND_DOWN", "NORMAL"],
    params: {
      baseBars: 8,
      maxBaseRangeAtr: 3.0,
      rsiPeriod: 14,
      rsiLongMin: 52,
      rsiShortMax: 48,
      htfSrTouchAtr: 0.75
    },
    citations: [
      { sourceId: "rayner-reversal", page: "pp. 6-15", chunkKey: "rayner-reversal:p006" },
      { sourceId: "emperorbtc-stop-loss", page: "pp. 1-19", chunkKey: "emperorbtc-stop-loss:p001" }
    ],
    conflictResolutions: ["CONFLICT-SESSION-FILTER-FX-VS-CRYPTO", "CONFLICT-FIXED-PIP-VS-VOLATILITY-SL"]
  }),
  freezeSpec({
    strategyId: "KB-RAYNER-STAGE-REV-4H",
    version: "1.0.0",
    family: "TREND_REVERSAL_MOMENTUM",
    title: "Rayner HTF S/R + Stage 1/3 Accumulation/Distribution Breakout + RSI (4h)",
    timeframe: "4h",
    htfTimeframe: "1d",
    htfConfirmationRule: "Price within 0.75*ATR_1d of 1d major swing low (LONG) or swing high (SHORT)",
    directionRules: ["LONG", "SHORT"],
    stopLossMethod: "STRUCTURE_ATR_BUFFER",
    stopLossParams: { atrPeriod: 14, atrMultiplier: 0.25, minStopDistancePct: 0.8, maxStopDistancePct: 8.0 },
    takeProfitRules: DEFAULT_TP,
    invalidation: "Close back below Stage 1 base low (LONG) or above Stage 3 base high (SHORT) +/- 0.25*ATR(14)",
    cooldownBars: 4,
    maxHoldingBars: 36,
    regimeEligibility: ["RANGE", "TREND_UP", "TREND_DOWN", "NORMAL"],
    params: {
      baseBars: 6,
      maxBaseRangeAtr: 3.0,
      rsiPeriod: 14,
      rsiLongMin: 52,
      rsiShortMax: 48,
      htfSrTouchAtr: 0.75
    },
    citations: [
      { sourceId: "rayner-reversal", page: "pp. 6-15", chunkKey: "rayner-reversal:p006" },
      { sourceId: "emperorbtc-stop-loss", page: "pp. 1-19", chunkKey: "emperorbtc-stop-loss:p001" }
    ],
    conflictResolutions: ["CONFLICT-SESSION-FILTER-FX-VS-CRYPTO", "CONFLICT-FIXED-PIP-VS-VOLATILITY-SL"]
  }),

  // Family 6: Trend pullback to EMA + EmperorBTC Day Trading
  freezeSpec({
    strategyId: "KB-EMP-EMA-PULLBACK-1H",
    version: "1.0.0",
    family: "EMA_PULLBACK_AND_EMP_DAY",
    title: "EmperorBTC Trend Pullback to EMA(21) with Structure Stop (1h)",
    timeframe: "1h",
    htfTimeframe: "4h",
    htfConfirmationRule: "4h EMA(21) > EMA(55) for LONG, EMA(21) < EMA(55) for SHORT",
    directionRules: ["LONG", "SHORT"],
    stopLossMethod: "STRUCTURE_ATR_BUFFER",
    stopLossParams: { atrPeriod: 14, atrMultiplier: 0.25, minStopDistancePct: 0.4, maxStopDistancePct: 6.0 },
    takeProfitRules: DEFAULT_TP,
    invalidation: "Close below 5-bar structural swing low (LONG) or above 5-bar swing high (SHORT) +/- 0.25*ATR(14)",
    cooldownBars: 6,
    maxHoldingBars: 48,
    regimeEligibility: ["TREND_UP", "TREND_DOWN", "NORMAL"],
    params: {
      emaFast: 21,
      emaSlow: 55,
      pullbackTouchAtr: 0.35,
      swingLookbackBars: 5
    },
    citations: [
      { sourceId: "emperorbtc-stop-loss", page: "pp. 1-19", chunkKey: "emperorbtc-stop-loss:p001" },
      { sourceId: "emperorbtc-manual", page: "pp. 142-149", chunkKey: "emperorbtc-manual:p142" }
    ],
    conflictResolutions: ["CONFLICT-SESSION-FILTER-FX-VS-CRYPTO", "CONFLICT-FIXED-PIP-VS-VOLATILITY-SL"]
  }),
  freezeSpec({
    strategyId: "KB-EMP-DAY1-15M",
    version: "1.0.0",
    family: "EMA_PULLBACK_AND_EMP_DAY",
    title: "EmperorBTC Strategy 1: UTC Fib Pivots + Session VWAP + Stoch RSI K/D (15m)",
    timeframe: "15m",
    htfTimeframe: null,
    htfConfirmationRule: "24/7 UTC intraday (no HTF gate, no Stoch RSI OB/OS gate per TA 2.pdf p.146)",
    directionRules: ["LONG", "SHORT"],
    stopLossMethod: "STRUCTURE_ATR_BUFFER",
    stopLossParams: { atrPeriod: 14, atrMultiplier: 0.25, minStopDistancePct: 0.25, maxStopDistancePct: 4.5 },
    takeProfitRules: DEFAULT_TP,
    invalidation: "Close beyond 5-bar swing extreme +/- 0.25*ATR(14)",
    cooldownBars: 8,
    maxHoldingBars: 32,
    regimeEligibility: ["TREND_UP", "TREND_DOWN", "RANGE", "NORMAL"],
    params: {
      pivotTouchAtr: 0.35,
      rsiPeriod: 14,
      stochPeriod: 14,
      smoothK: 3,
      smoothD: 3,
      ignoreObOs: true,
      swingLookbackBars: 5
    },
    citations: [
      { sourceId: "emperorbtc-manual", page: "pp. 142-149", chunkKey: "emperorbtc-manual:p142" },
      { sourceId: "emperorbtc-manual", page: "p. 146", chunkKey: "emperorbtc-manual:p146" },
      { sourceId: "emperorbtc-strategy-image", page: "infographic", chunkKey: "emperorbtc-strategy-image:01" }
    ],
    conflictResolutions: [
      "CONFLICT-SESSION-FILTER-FX-VS-CRYPTO",
      "CONFLICT-STOCH-RSI-OB-OS",
      "CONFLICT-FIXED-PIP-VS-VOLATILITY-SL"
    ]
  })
]);

if (CRYPTO_KB_STRATEGY_SPECS.length > MAX_PRE_REGISTERED_VARIANTS) {
  throw new Error(`Too many pre-registered variants: ${CRYPTO_KB_STRATEGY_SPECS.length} > ${MAX_PRE_REGISTERED_VARIANTS}`);
}

export function getCryptoKbSpec(strategyId: string): CryptoKbStrategySpec {
  const found = CRYPTO_KB_STRATEGY_SPECS.find((s) => s.strategyId === strategyId);
  if (!found) {
    throw new Error(`Unknown pre-registered crypto KB strategy: ${strategyId}`);
  }
  return found;
}
