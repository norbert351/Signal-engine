import {
  isEventActiveAt,
  transitionMarketEvent,
  type CanonicalMarketEvent,
  type MarketEventState,
  type MarketEventTransition
} from "./market-events.js";

export type RejectionCode =
  | "DUPLICATE_EVENT"
  | "EVENT_ALREADY_CONSUMED"
  | "EVENT_EXPIRED"
  | "INVALIDATED_STRUCTURE"
  | "INSUFFICIENT_DATA"
  | "STALE_DATA"
  | "QUANTITATIVE_VALIDATION_FAILED"
  | "INTELLIGENCE_INSUFFICIENT_DATA"
  | "RISK_VALIDATION_FAILED"
  | "REENTRY_COOLDOWN_ACTIVE"
  | "CORRELATED_EXPOSURE_LIMIT"
  | "STRATEGY_DISABLED"
  | "STRATEGY_UNAPPROVED"
  | "NO_QUALIFYING_EVENT";

export type EventDeduplicationStats = {
  totalEventsRegistered: number;
  duplicateEventsPrevented: number;
  signalsConsumed: number;
  duplicateSignalsPrevented: number;
};

export interface EventDeduplicationStore {
  registerEvent(event: CanonicalMarketEvent): { event: CanonicalMarketEvent; isDuplicate: boolean };
  getEvent(eventKey: string): CanonicalMarketEvent | undefined;
  listEvents(): CanonicalMarketEvent[];
  listTransitions(eventKey?: string): MarketEventTransition[];
  transitionEvent(eventKey: string, toState: MarketEventState, timestamp: number, reason: string, candleRef?: string): CanonicalMarketEvent;
  hasStrategyConsumedEvent(eventKey: string, strategyKey: string): boolean;
  recordStrategyConsumption(eventKey: string, strategyKey: string, signalKey: string, timestamp: number): boolean;
  getStats(): EventDeduplicationStats;
}

export class InMemoryEventDeduplicationStore implements EventDeduplicationStore {
  private readonly events = new Map<string, CanonicalMarketEvent>();
  private readonly transitions: MarketEventTransition[] = [];
  private readonly consumedByStrategy = new Map<string, { signalKey: string; timestamp: number }>();
  private duplicateEventsPrevented = 0;
  private duplicateSignalsPrevented = 0;

  registerEvent(event: CanonicalMarketEvent): { event: CanonicalMarketEvent; isDuplicate: boolean } {
    const existing = this.events.get(event.eventKey);
    if (existing) {
      this.duplicateEventsPrevented += 1;
      return { event: existing, isDuplicate: true };
    }
    const stored: CanonicalMarketEvent = { ...event };
    this.events.set(stored.eventKey, stored);
    this.transitions.push({
      eventKey: stored.eventKey,
      fromState: null,
      toState: stored.state,
      timestamp: stored.confirmationTimestamp,
      reason: "canonical_event_registered"
    });
    return { event: stored, isDuplicate: false };
  }

  getEvent(eventKey: string): CanonicalMarketEvent | undefined {
    return this.events.get(eventKey);
  }

  listEvents(): CanonicalMarketEvent[] {
    return [...this.events.values()];
  }

  listTransitions(eventKey?: string): MarketEventTransition[] {
    if (!eventKey) return [...this.transitions];
    return this.transitions.filter((t) => t.eventKey === eventKey);
  }

  transitionEvent(eventKey: string, toState: MarketEventState, timestamp: number, reason: string, candleRef?: string): CanonicalMarketEvent {
    const current = this.events.get(eventKey);
    if (!current) throw new Error(`Unknown canonical event: ${eventKey}`);
    const { event: updated, transition } = transitionMarketEvent(current, toState, timestamp, reason, candleRef);
    this.events.set(eventKey, updated);
    this.transitions.push(transition);
    return updated;
  }

  hasStrategyConsumedEvent(eventKey: string, strategyKey: string): boolean {
    return this.consumedByStrategy.has(`${eventKey}::${strategyKey}`);
  }

  recordStrategyConsumption(eventKey: string, strategyKey: string, signalKey: string, timestamp: number): boolean {
    const key = `${eventKey}::${strategyKey}`;
    if (this.consumedByStrategy.has(key)) {
      this.duplicateSignalsPrevented += 1;
      return false;
    }
    this.consumedByStrategy.set(key, { signalKey, timestamp });
    return true;
  }

  getStats(): EventDeduplicationStats {
    return {
      totalEventsRegistered: this.events.size,
      duplicateEventsPrevented: this.duplicateEventsPrevented,
      signalsConsumed: this.consumedByStrategy.size,
      duplicateSignalsPrevented: this.duplicateSignalsPrevented
    };
  }
}

export function checkEventConsumptionEligibility(input: {
  event: CanonicalMarketEvent;
  strategyKey: string;
  evaluationTimestamp: number;
  store: EventDeduplicationStore;
  allowMultipleSignalsPerEvent?: boolean;
}): { allowed: boolean; reasonCode?: RejectionCode; reason?: string } {
  if (input.event.state === "INVALIDATED" || input.event.state === "SUPERSEDED") {
    return {
      allowed: false,
      reasonCode: "INVALIDATED_STRUCTURE",
      reason: `Event ${input.event.eventKey} is ${input.event.state}`
    };
  }
  if (input.event.state === "EXPIRED" || input.evaluationTimestamp > input.event.expiresAtTimestamp) {
    return {
      allowed: false,
      reasonCode: "EVENT_EXPIRED",
      reason: `Event ${input.event.eventKey} expired at ${input.event.expiresAtTimestamp}`
    };
  }
  if (!isEventActiveAt(input.event, input.evaluationTimestamp)) {
    return {
      allowed: false,
      reasonCode: "EVENT_ALREADY_CONSUMED",
      reason: `Event ${input.event.eventKey} is not active (${input.event.state})`
    };
  }
  if (!input.allowMultipleSignalsPerEvent && input.store.hasStrategyConsumedEvent(input.event.eventKey, input.strategyKey)) {
    return {
      allowed: false,
      reasonCode: "DUPLICATE_EVENT",
      reason: `Strategy ${input.strategyKey} already consumed canonical event ${input.event.eventKey}`
    };
  }
  return { allowed: true };
}
