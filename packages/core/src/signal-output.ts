import { deterministicHexHash } from "./news-intelligence.js";
import type { Direction } from "./index.js";

export type StrategyTier = "DISABLED" | "SHADOW" | "EXPERIMENTAL" | "QUALIFIED" | "SYNTHETIC_TEST";

export type SignalTargetLevel = {
  label: "TP1" | "TP2" | "TP3";
  price: number;
  rewardRisk: number;
  allocationPct: number;
};

export type SignalOutputRecord = {
  signalId: string;
  symbol: string;
  direction: Direction;
  timeframe: string;
  candleCloseTime: string;
  strategyId: string;
  strategyVersion: string;
  strategyTier: StrategyTier;
  specHash: string;
  isSynthetic: boolean;
  regime: string;
  entry: {
    price: number;
    min: number;
    max: number;
  };
  stopLoss: number;
  targets: SignalTargetLevel[];
  rewardRisk: number;
  riskPctOfPrice: number;
  htfAlignmentSummary: string;
  htfConflicts: string[];
  reasons: string[];
  riskWarnings: string[];
  validityWindowSeconds: number;
  expiresAt: string;
  createdAt: string;
  dataFreshnessSeconds: number;
  measuredEvidence?: {
    trades: number;
    oosPf: number;
    forwardRecord: string;
  };
  aiContextNote?: string;
};

export type PreSendGateInput = {
  signal: SignalOutputRecord;
  symbolFresh: boolean;
  htfFresh: boolean;
  minRewardRisk?: number;
  minStopPct?: number;
  maxStopPct?: number;
  atrValue?: number;
  duplicateExists: boolean;
  cooldownActive: boolean;
  openSignalCount: number;
  maxConcurrentOpen?: number;
  sameDirectionHighCorrCount: number;
  maxCorrelatedSameDirection?: number;
  currentPrice: number;
  entryTolerancePct?: number;
  systemHealthStatus: "ok" | "degraded" | "error";
  deliveryPaused: boolean;
};

export type PreSendGateResult = {
  allowed: boolean;
  reasonCodes: string[];
  primaryReason: string | null;
};

export function computeDeterministicSignalId(input: {
  specHash: string;
  symbol: string;
  timeframe: string;
  candleCloseTime: string;
  direction: Direction;
}): string {
  const canonical = [
    input.specHash.trim(),
    input.symbol.trim().toUpperCase(),
    input.timeframe.trim(),
    input.candleCloseTime.trim(),
    input.direction
  ].join("|");
  return deterministicHexHash(canonical).slice(0, 24);
}

export function validateAiContextNote(aiNote: string | undefined, signal: SignalOutputRecord): string | undefined {
  if (!aiNote || !aiNote.trim()) return undefined;
  const cleaned = aiNote.replace(/\s+/g, " ").trim().slice(0, 220);
  // Rule 2: AI never creates or alters prices/levels. If AI text mentions a number that looks like a price
  // near entry/stop/targets, verify it matches one of the quantitative levels within 0.5%, else reject AI note.
  const nums = cleaned.match(/\b\d+(?:\.\d+)?\b/g) ?? [];
  const quantLevels = [
    signal.entry.price,
    signal.stopLoss,
    ...signal.targets.map((t) => t.price)
  ].filter((x) => Number.isFinite(x) && x > 0);

  for (const raw of nums) {
    const val = Number(raw);
    if (!Number.isFinite(val) || val <= 0) continue;
    // Only check numbers within 50% of entry price (i.e. price-like numbers, not R:R or percentages)
    if (val >= signal.entry.price * 0.5 && val <= signal.entry.price * 1.5) {
      const matchesQuant = quantLevels.some((q) => Math.abs(val - q) / q <= 0.005);
      if (!matchesQuant) {
        return undefined;
      }
    }
  }
  return cleaned;
}

export function evaluatePreSendGates(input: PreSendGateInput): PreSendGateResult {
  const reasons: string[] = [];
  const sig = input.signal;
  const minRr = input.minRewardRisk ?? 1.5;
  const minStopPct = input.minStopPct ?? 0.2;
  const maxStopPct = input.maxStopPct ?? 8.0;
  const maxOpen = input.maxConcurrentOpen ?? 5;
  const maxCorr = input.maxCorrelatedSameDirection ?? 2;
  const entryTolPct = input.entryTolerancePct ?? 0.75;

  if (!["EXPERIMENTAL", "QUALIFIED", "SYNTHETIC_TEST"].includes(sig.strategyTier)) {
    reasons.push("TIER_NOT_SENDABLE");
  }
  if (!input.symbolFresh) {
    reasons.push("STALE_SYMBOL_DATA");
  }
  if (!input.htfFresh) {
    reasons.push("STALE_HTF_DATA");
  }
  if (!Number.isFinite(sig.rewardRisk) || sig.rewardRisk < minRr) {
    reasons.push("MIN_REWARD_RISK");
  }
  if (!Number.isFinite(sig.riskPctOfPrice) || sig.riskPctOfPrice < minStopPct || sig.riskPctOfPrice > maxStopPct) {
    reasons.push("STOP_DISTANCE_OUT_OF_BOUNDS");
  }
  if (input.atrValue !== undefined && input.atrValue > 0) {
    const stopDist = Math.abs(sig.entry.price - sig.stopLoss);
    if (stopDist < 0.25 * input.atrValue || stopDist > 5.0 * input.atrValue) {
      reasons.push("STOP_ATR_BOUNDS");
    }
  }
  if (input.duplicateExists) {
    reasons.push("DUPLICATE_SIGNAL");
  }
  if (input.cooldownActive) {
    reasons.push("COOLDOWN_ACTIVE");
  }
  if (input.openSignalCount >= maxOpen) {
    reasons.push("MAX_CONCURRENT_OPEN");
  }
  if (input.sameDirectionHighCorrCount >= maxCorr) {
    reasons.push("CORRELATED_EXPOSURE_CAP");
  }
  if (input.currentPrice > 0 && sig.entry.price > 0) {
    const driftPct = (Math.abs(input.currentPrice - sig.entry.price) / sig.entry.price) * 100;
    if (driftPct > entryTolPct) {
      reasons.push("ENTRY_TOLERANCE_EXCEEDED");
    }
  }
  if (input.systemHealthStatus === "error") {
    reasons.push("SYSTEM_HEALTH_DEGRADED");
  }
  if (input.deliveryPaused) {
    reasons.push("DELIVERY_PAUSED");
  }

  return {
    allowed: reasons.length === 0,
    reasonCodes: reasons,
    primaryReason: reasons[0] ?? null
  };
}

export function escapeTelegramHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

const FOOTER_TEXT = "Hypothetical research signal. Not financial advice. No execution.";

export function formatCryptoSignalHtml(signal: SignalOutputRecord): string {
  const tierBadge =
    signal.strategyTier === "SYNTHETIC_TEST"
      ? "TEST / SYNTHETIC — NOT A LIVE STRATEGY"
      : signal.strategyTier === "EXPERIMENTAL"
        ? "EXPERIMENTAL / UNVALIDATED"
        : signal.strategyTier;

  const lines: string[] = [
    `<b>[${escapeTelegramHtml(tierBadge)}]</b>`,
    `<b>${escapeTelegramHtml(signal.symbol)} | ${escapeTelegramHtml(signal.direction)} | ${escapeTelegramHtml(signal.timeframe)}</b>`,
    `Strategy: <code>${escapeTelegramHtml(signal.strategyId)}</code> v${escapeTelegramHtml(signal.strategyVersion)} (${escapeTelegramHtml(signal.regime)})`,
    ``,
    `<b>Levels</b>`,
    `• Entry: <code>${signal.entry.price}</code> (zone ${signal.entry.min}–${signal.entry.max})`,
    `• Stop-Loss: <code>${signal.stopLoss}</code> (-${signal.riskPctOfPrice.toFixed(2)}%)`,
    ...signal.targets.map((t) => `• ${t.label} (${t.allocationPct}%): <code>${t.price}</code> (${t.rewardRisk.toFixed(2)}R)`),
    `• R:R: <code>${signal.rewardRisk.toFixed(2)}R</code>`,
    ``,
    `<b>Why</b>`,
    ...signal.reasons.slice(0, 5).map((r) => `• ${escapeTelegramHtml(r)}`),
    ``,
    `<b>HTF Context:</b> ${escapeTelegramHtml(signal.htfAlignmentSummary)}`,
    ...(signal.htfConflicts.length > 0 ? [`<b>Conflicts:</b> ${escapeTelegramHtml(signal.htfConflicts.join("; "))}`] : []),
    `<b>Invalidation:</b> Close beyond stop-loss <code>${signal.stopLoss}</code> or expiry <code>${escapeTelegramHtml(signal.expiresAt)}</code>`,
    `<b>Risks:</b> ${escapeTelegramHtml(signal.riskWarnings.join("; ") || "Standard crypto perpetual volatility")}`,
    `<b>Signal ID:</b> <code>${escapeTelegramHtml(signal.signalId)}</code>`,
    `<b>Timestamps:</b> generated <code>${escapeTelegramHtml(signal.createdAt)}</code> | candle <code>${escapeTelegramHtml(signal.candleCloseTime)}</code> (freshness ${signal.dataFreshnessSeconds}s)`
  ];

  if (signal.strategyTier === "EXPERIMENTAL" && signal.measuredEvidence) {
    lines.push(
      `<b>Evidence:</b> n=${signal.measuredEvidence.trades}, OOS PF=${signal.measuredEvidence.oosPf.toFixed(2)}, forward=${escapeTelegramHtml(signal.measuredEvidence.forwardRecord)}`
    );
  }

  const safeAi = validateAiContextNote(signal.aiContextNote, signal);
  if (safeAi) {
    lines.push(`<b>AI Note:</b> ${escapeTelegramHtml(safeAi)}`);
  }

  lines.push(``, `<i>${FOOTER_TEXT}</i>`);
  let msg = lines.join("\n");
  if (msg.length > 4096) {
    const suffix = `\n...\n<i>${FOOTER_TEXT}</i>`;
    msg = msg.slice(0, 4096 - suffix.length) + suffix;
  }
  return msg;
}

export type SignalLifecycleEventType =
  | "ENTRY_TRIGGERED"
  | "TP1_HIT"
  | "TP2_HIT"
  | "TP3_HIT"
  | "STOP_TO_BREAKEVEN"
  | "STOPPED_OUT"
  | "EXPIRED_UNFILLED"
  | "INVALIDATED"
  | "AMBIGUOUS_OUTCOME";

export function formatLifecycleUpdateHtml(input: {
  symbol: string;
  direction: Direction;
  timeframe: string;
  eventType: SignalLifecycleEventType;
  realizedNetR: number | null;
  price?: number;
  note?: string;
  isSynthetic?: boolean;
}): string {
  const prefix = input.isSynthetic ? "[TEST / SYNTHETIC] " : "";
  const rText = input.realizedNetR === null ? "pending" : `${input.realizedNetR >= 0 ? "+" : ""}${input.realizedNetR.toFixed(2)}R`;
  const lines = [
    `<b>${escapeTelegramHtml(prefix)}Lifecycle Update: ${escapeTelegramHtml(input.symbol)} ${escapeTelegramHtml(input.direction)} (${escapeTelegramHtml(input.timeframe)})</b>`,
    `• Event: <code>${escapeTelegramHtml(input.eventType)}</code>`,
    ...(input.price !== undefined ? [`• Price: <code>${input.price}</code>`] : []),
    `• Realized Hypothetical R: <code>${escapeTelegramHtml(rText)}</code>`,
    ...(input.note ? [`• Note: ${escapeTelegramHtml(input.note)}`] : []),
    `<i>${FOOTER_TEXT}</i>`
  ];
  return lines.join("\n");
}
