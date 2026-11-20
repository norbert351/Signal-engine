import { onlyClosedCandles, type Candle } from "./index.js";
import { analyzeMarketStructure, supportResistance } from "./indicators.js";
import { detectMarketRegime, type MarketRegimeAssessment } from "./market-regime.js";
import { analyzeLiquidity, type LiquidityLevel, type LiquiditySweepEvent } from "./market-structure.js";

export type TimeframeRole = "1d" | "4h" | "1h" | "15m" | "5m" | "1m";

export type StructuralAlignmentState =
  | "STRONG_ALIGNMENT"
  | "PARTIAL_ALIGNMENT"
  | "COUNTERTREND_MOVEMENT"
  | "CONFLICTING_STRUCTURE"
  | "TRANSITIONAL"
  | "INSUFFICIENT_EVIDENCE";

export type TimeframeSnapshot = {
  timeframe: TimeframeRole;
  candleCount: number;
  latestCloseTime: number | null;
  dataQualityState: string;
  regime: MarketRegimeAssessment;
  structureTrend: "up" | "down" | "range";
  nearestSupport?: number;
  nearestResistance?: number;
  recentSweep?: LiquiditySweepEvent;
};

export type MultiTimeframeAssessment = {
  mtfVersion: "mtf-v1";
  calibrationNote: "uncalibrated_deterministic_score";
  symbol: string;
  snapshotTimestamp: number;
  overallDirectionalContext: "BULLISH" | "BEARISH" | "NEUTRAL" | "CONFLICTING";
  higherTimeframeBias: "BULLISH" | "BEARISH" | "NEUTRAL" | "CONFLICTING";
  primaryTimeframeRegime: MarketRegimeAssessment["regime"];
  lowerTimeframeConfirmation: "CONFIRMING" | "DIVERGING" | "NEUTRAL" | "UNAVAILABLE";
  structuralAlignment: StructuralAlignmentState;
  conflictingEvidence: string[];
  keyLevels: {
    supports: number[];
    resistances: number[];
    liquidityLevels: LiquidityLevel[];
  };
  candleTimestamps: Partial<Record<TimeframeRole, number | null>>;
  dataFreshness: Partial<Record<TimeframeRole, string>>;
  evidenceStrength: number;
  reasonsForUncertainty: string[];
  timeframes: Partial<Record<TimeframeRole, TimeframeSnapshot>>;
};

export function analyzeMultiTimeframe(input: {
  symbol: string;
  snapshotTimestamp: number;
  candlesByTimeframe: Partial<Record<TimeframeRole, Candle[]>>;
  dataQualityByTimeframe?: Partial<Record<TimeframeRole, string>>;
}): MultiTimeframeAssessment {
  const order: TimeframeRole[] = ["1d", "4h", "1h", "15m", "5m", "1m"];
  const snapshots: Partial<Record<TimeframeRole, TimeframeSnapshot>> = {};
  const candleTimestamps: Partial<Record<TimeframeRole, number | null>> = {};
  const dataFreshness: Partial<Record<TimeframeRole, string>> = {};
  const reasonsForUncertainty: string[] = [];
  const conflictingEvidence: string[] = [];
  const supports: number[] = [];
  const resistances: number[] = [];
  const liquidityLevels: LiquidityLevel[] = [];

  for (const tf of order) {
    const raw = input.candlesByTimeframe[tf];
    if (!raw) continue;
    // Strict synchronization: only closed candles at or before snapshotTimestamp
    const synced = onlyClosedCandles(raw).filter((c) => c.closeTime <= input.snapshotTimestamp);
    const dq = input.dataQualityByTimeframe?.[tf] ?? (synced.length >= 60 ? "HEALTHY" : "INCOMPLETE");
    const regime = detectMarketRegime(synced, { dataQualityState: dq });
    const struct = analyzeMarketStructure(synced, 2, 2);
    const sr = synced.length >= 10 ? supportResistance(synced, 120, 0.005) : { supports: [], resistances: [] };
    const liq = analyzeLiquidity(synced, 2, 2, 0.002, 15);
    const latestClose = synced.at(-1)?.closeTime ?? null;

    candleTimestamps[tf] = latestClose;
    dataFreshness[tf] = dq;
    if (dq !== "HEALTHY" && (tf === "1d" || tf === "4h" || tf === "1h" || tf === "15m")) {
      reasonsForUncertainty.push(`${tf} data quality is ${dq}`);
    }
    if (sr.supports[0]) supports.push(sr.supports[0].price);
    if (sr.resistances[0]) resistances.push(sr.resistances[0].price);
    if (tf === "4h" || tf === "1d") liquidityLevels.push(...liq.levels.slice(0, 4));

    const recentSweep = liq.sweeps.at(-1);
    snapshots[tf] = {
      timeframe: tf,
      candleCount: synced.length,
      latestCloseTime: latestClose,
      dataQualityState: dq,
      regime,
      structureTrend: struct.trend,
      ...(sr.supports[0] ? { nearestSupport: sr.supports[0].price } : {}),
      ...(sr.resistances[0] ? { nearestResistance: sr.resistances[0].price } : {}),
      ...(recentSweep ? { recentSweep } : {})
    };
  }

  const d1 = snapshots["1d"]?.regime.directionalBias;
  const h4 = snapshots["4h"]?.regime.directionalBias;
  const h1 = snapshots["1h"]?.regime.directionalBias;
  const m15 = snapshots["15m"]?.regime.directionalBias;

  let higherTimeframeBias: MultiTimeframeAssessment["higherTimeframeBias"] = "NEUTRAL";
  if (d1 && h4) {
    if (d1 === h4 && (d1 === "BULLISH" || d1 === "BEARISH")) higherTimeframeBias = d1;
    else if (d1 !== "NEUTRAL" && h4 !== "NEUTRAL" && d1 !== h4) {
      higherTimeframeBias = "CONFLICTING";
      conflictingEvidence.push(`1d (${d1}) conflicts with 4h (${h4})`);
    } else if (d1 !== "NEUTRAL") higherTimeframeBias = d1;
    else if (h4 !== "NEUTRAL") higherTimeframeBias = h4;
  } else {
    higherTimeframeBias = d1 ?? h4 ?? "NEUTRAL";
  }

  if (h1 && higherTimeframeBias !== "NEUTRAL" && higherTimeframeBias !== "CONFLICTING" && h1 !== "NEUTRAL" && h1 !== higherTimeframeBias) {
    conflictingEvidence.push(`1h (${h1}) opposes HTF bias (${higherTimeframeBias})`);
  }
  if (m15 && higherTimeframeBias !== "NEUTRAL" && higherTimeframeBias !== "CONFLICTING" && m15 !== "NEUTRAL" && m15 !== higherTimeframeBias) {
    conflictingEvidence.push(`15m (${m15}) is countertrend to HTF bias (${higherTimeframeBias})`);
  }

  let lowerTimeframeConfirmation: MultiTimeframeAssessment["lowerTimeframeConfirmation"] = "UNAVAILABLE";
  if (m15) {
    if (higherTimeframeBias === "BULLISH" || higherTimeframeBias === "BEARISH") {
      lowerTimeframeConfirmation = m15 === higherTimeframeBias ? "CONFIRMING" : m15 === "NEUTRAL" ? "NEUTRAL" : "DIVERGING";
    } else {
      lowerTimeframeConfirmation = "NEUTRAL";
    }
  }

  const coreTfs: TimeframeRole[] = ["1d", "4h", "1h", "15m"];
  const availableCore = coreTfs.filter((tf) => snapshots[tf] && snapshots[tf]!.regime.regime !== "UNCERTAIN");
  let structuralAlignment: StructuralAlignmentState = "INSUFFICIENT_EVIDENCE";
  let evidenceStrength = 25;

  if (availableCore.length < 2) {
    structuralAlignment = "INSUFFICIENT_EVIDENCE";
    reasonsForUncertainty.push("Fewer than 2 core timeframes have sufficient history");
    evidenceStrength = 20;
  } else if (higherTimeframeBias === "CONFLICTING") {
    structuralAlignment = "CONFLICTING_STRUCTURE";
    evidenceStrength = 35;
  } else if (snapshots["4h"]?.regime.regime === "TRANSITIONING" || snapshots["1h"]?.regime.regime === "TRANSITIONING") {
    structuralAlignment = "TRANSITIONAL";
    evidenceStrength = 45;
  } else if (
    (higherTimeframeBias === "BULLISH" || higherTimeframeBias === "BEARISH") &&
    h1 === higherTimeframeBias &&
    m15 === higherTimeframeBias
  ) {
    structuralAlignment = "STRONG_ALIGNMENT";
    evidenceStrength = 85;
  } else if (
    (higherTimeframeBias === "BULLISH" || higherTimeframeBias === "BEARISH") &&
    (m15 !== "NEUTRAL" && m15 !== undefined && m15 !== higherTimeframeBias)
  ) {
    structuralAlignment = "COUNTERTREND_MOVEMENT";
    evidenceStrength = 55;
  } else if (higherTimeframeBias === "BULLISH" || higherTimeframeBias === "BEARISH") {
    structuralAlignment = "PARTIAL_ALIGNMENT";
    evidenceStrength = 65;
  } else {
    structuralAlignment = "TRANSITIONAL";
    evidenceStrength = 45;
  }

  const overallDirectionalContext: MultiTimeframeAssessment["overallDirectionalContext"] =
    higherTimeframeBias === "CONFLICTING" ? "CONFLICTING" : higherTimeframeBias;

  return {
    mtfVersion: "mtf-v1",
    calibrationNote: "uncalibrated_deterministic_score",
    symbol: input.symbol,
    snapshotTimestamp: input.snapshotTimestamp,
    overallDirectionalContext,
    higherTimeframeBias,
    primaryTimeframeRegime: snapshots["4h"]?.regime.regime ?? snapshots["1h"]?.regime.regime ?? "UNCERTAIN",
    lowerTimeframeConfirmation,
    structuralAlignment,
    conflictingEvidence,
    keyLevels: {
      supports: [...new Set(supports)].sort((a, b) => b - a),
      resistances: [...new Set(resistances)].sort((a, b) => a - b),
      liquidityLevels
    },
    candleTimestamps,
    dataFreshness,
    evidenceStrength,
    reasonsForUncertainty,
    timeframes: snapshots
  };
}

export type CausalMtfAuditResult = {
  causalValid: boolean;
  evaluationTimestamp: number;
  violations: string[];
  sourceTimestamps: Partial<Record<TimeframeRole, number | null>>;
};

export function verifyMtfCausalIntegrity(input: {
  evaluationTimestamp: number;
  assessment: MultiTimeframeAssessment;
  eventConfirmationTimestamps?: number[];
  intelligenceTimestamp?: number | null;
  crossMarketTimestamps?: number[];
  newsTimestamps?: number[];
}): CausalMtfAuditResult {
  const violations: string[] = [];
  for (const [tf, ts] of Object.entries(input.assessment.candleTimestamps)) {
    if (ts !== null && ts !== undefined && ts > input.evaluationTimestamp) {
      violations.push(`HTF/LTF candle timestamp leakage on ${tf}: ${ts} > ${input.evaluationTimestamp}`);
    }
  }
  for (const ts of input.eventConfirmationTimestamps ?? []) {
    if (ts > input.evaluationTimestamp) {
      violations.push(`Event confirmation timestamp leakage: ${ts} > ${input.evaluationTimestamp}`);
    }
  }
  if (input.intelligenceTimestamp !== null && input.intelligenceTimestamp !== undefined && input.intelligenceTimestamp > input.evaluationTimestamp) {
    violations.push(`Intelligence snapshot leakage: ${input.intelligenceTimestamp} > ${input.evaluationTimestamp}`);
  }
  for (const ts of input.crossMarketTimestamps ?? []) {
    if (ts > input.evaluationTimestamp) {
      violations.push(`Cross-market timestamp leakage: ${ts} > ${input.evaluationTimestamp}`);
    }
  }
  for (const ts of input.newsTimestamps ?? []) {
    if (ts > input.evaluationTimestamp) {
      violations.push(`News publication timestamp leakage: ${ts} > ${input.evaluationTimestamp}`);
    }
  }
  return {
    causalValid: violations.length === 0,
    evaluationTimestamp: input.evaluationTimestamp,
    violations,
    sourceTimestamps: input.assessment.candleTimestamps
  };
}
