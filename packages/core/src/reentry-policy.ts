import type { RejectionCode } from "./event-deduplication.js";
import type { Direction } from "./index.js";
import { timeframeMs, type CanonicalMarketEvent, type MarketEventState } from "./market-events.js";

export type ReentryPolicyConfig = {
  allowSameEvent: boolean;
  maxSignalsPerEvent: number;
  requireNewQualifyingEvent: boolean;
  requireOneOpenPerSymbolStrategy: boolean;
  minBarsBetweenSameDirection: number;
  allowOppositeDirectionOnNewEvent: boolean;
};

export const DEFAULT_REENTRY_POLICY: ReentryPolicyConfig = {
  allowSameEvent: false,
  maxSignalsPerEvent: 1,
  requireNewQualifyingEvent: true,
  requireOneOpenPerSymbolStrategy: true,
  minBarsBetweenSameDirection: 0,
  allowOppositeDirectionOnNewEvent: true
};

export type PriorSignalRecord = {
  signalKey: string;
  eventKey: string;
  instrument: string;
  strategyKey: string;
  timeframe: string;
  direction: Direction;
  evaluatedAt: number;
  isActive: boolean;
  resolvedAt?: number | null;
};

export function evaluateReentryPolicy(input: {
  event: CanonicalMarketEvent;
  strategyKey: string;
  direction: Direction;
  evaluationTimestamp: number;
  priorSignals: PriorSignalRecord[];
  policy?: Partial<ReentryPolicyConfig>;
}): { allowed: boolean; reasonCode?: RejectionCode; details: string } {
  const cfg: ReentryPolicyConfig = { ...DEFAULT_REENTRY_POLICY, ...input.policy };
  const sameStrategyInstrument = input.priorSignals.filter(
    (s) => s.instrument === input.event.instrument && s.strategyKey === input.strategyKey
  );

  // 1. Same canonical event check
  const sameEventSignals = sameStrategyInstrument.filter((s) => s.eventKey === input.event.eventKey);
  if (!cfg.allowSameEvent && sameEventSignals.length >= cfg.maxSignalsPerEvent) {
    return {
      allowed: false,
      reasonCode: "EVENT_ALREADY_CONSUMED",
      details: `Canonical event ${input.event.eventKey} already generated ${sameEventSignals.length} signal(s) for ${input.strategyKey}`
    };
  }

  // 2. Active open evaluation check (1 open per symbol+strategy by default)
  const activeSameSymbol = sameStrategyInstrument.filter((s) => s.isActive);
  if (cfg.requireOneOpenPerSymbolStrategy && activeSameSymbol.length > 0) {
    const active = activeSameSymbol[0]!;
    if (active.direction === input.direction || !cfg.allowOppositeDirectionOnNewEvent) {
      return {
        allowed: false,
        reasonCode: "REENTRY_COOLDOWN_ACTIVE",
        details: `Active shadow/signal ${active.signalKey} already open for ${input.event.instrument} ${input.strategyKey}`
      };
    }
  }

  // 3. Optional supplemental bar cooldown (never replaces event identity)
  if (cfg.minBarsBetweenSameDirection > 0) {
    const minMs = cfg.minBarsBetweenSameDirection * timeframeMs(input.event.timeframe);
    const recentSameDir = sameStrategyInstrument
      .filter((s) => s.direction === input.direction && s.timeframe === input.event.timeframe)
      .sort((a, b) => b.evaluatedAt - a.evaluatedAt)[0];
    if (recentSameDir && input.evaluationTimestamp - recentSameDir.evaluatedAt < minMs) {
      return {
        allowed: false,
        reasonCode: "REENTRY_COOLDOWN_ACTIVE",
        details: `Within ${cfg.minBarsBetweenSameDirection}-bar supplemental cooldown after ${recentSameDir.signalKey}`
      };
    }
  }

  return { allowed: true, details: "Re-entry permitted on new qualifying canonical event" };
}

export function evaluateEventInvalidation(input: {
  event: CanonicalMarketEvent;
  latestClosePrice: number;
  evaluationTimestamp: number;
  latestOppositeBreakTime?: number | null;
  dataQualityState?: string;
}): { shouldTransition: boolean; toState?: MarketEventState; reason?: string } {
  if (input.event.state === "CONSUMED" || input.event.state === "INVALIDATED" || input.event.state === "EXPIRED" || input.event.state === "SUPERSEDED") {
    return { shouldTransition: false };
  }
  if (input.evaluationTimestamp > input.event.expiresAtTimestamp) {
    return { shouldTransition: true, toState: "EXPIRED", reason: "event_ttl_expired" };
  }
  if (input.dataQualityState && ["INVALID", "UNAVAILABLE"].includes(input.dataQualityState)) {
    return { shouldTransition: true, toState: "INVALIDATED", reason: `data_quality_${input.dataQualityState.toLowerCase()}` };
  }
  if (
    input.latestOppositeBreakTime &&
    input.latestOppositeBreakTime > input.event.confirmationTimestamp &&
    input.latestOppositeBreakTime <= input.evaluationTimestamp
  ) {
    return { shouldTransition: true, toState: "SUPERSEDED", reason: "opposite_structural_break_confirmed" };
  }
  if (input.event.eventType === "BREAK_OF_STRUCTURE" || input.event.eventType === "CHANGE_OF_CHARACTER") {
    if (input.event.direction === "LONG" && input.latestClosePrice < input.event.structuralLevel * 0.98) {
      return { shouldTransition: true, toState: "INVALIDATED", reason: "structural_level_breached_below" };
    }
    if (input.event.direction === "SHORT" && input.latestClosePrice > input.event.structuralLevel * 1.02) {
      return { shouldTransition: true, toState: "INVALIDATED", reason: "structural_level_breached_above" };
    }
  }
  return { shouldTransition: false };
}
