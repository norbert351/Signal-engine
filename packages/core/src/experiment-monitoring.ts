export const EXPERIMENT_MONITORING_VERSION = "exp-mon-v1" as const;

export type ExperimentExecutionStatus =
  | "HEALTHY"
  | "HEALTHY_NO_SIGNALS"
  | "HEALTHY_WITH_SIGNALS"
  | "EXPECTED_SKIP"
  | "DELAYED"
  | "MISSED"
  | "FAILED"
  | "DUPLICATE"
  | "CONFIGURATION_MISMATCH"
  | "PERSISTENCE_FAILURE"
  | "UNKNOWN";

export type EvidenceQualityStatus =
  | "HEALTHY"
  | "HEALTHY_NO_SIGNALS"
  | "COLLECTING_EVIDENCE"
  | "INSUFFICIENT_EVIDENCE"
  | "DEGRADED"
  | "DELAYED"
  | "FAILED"
  | "CONFIGURATION_MISMATCH"
  | "DATA_INTEGRITY_WARNING"
  | "OUTCOME_RESOLUTION_WARNING"
  | "REVIEW_REQUIRED";

export type ExperimentRegistryProfile = {
  experimentId: string;
  strategyId: string;
  expectedConfigHash: string;
  expectedState: "RUNNING" | "OWNER_APPROVED" | "PAUSED";
  cronExpression: string;
  cadenceMs: number;
  graceWindowMs: number;
  observationUnit: "HOURLY" | "4H" | "DAILY";
  scriptPath: string;
  minForwardObservationDaysForEval: number;
  historicalBaseline?: {
    snapshotId: string;
    barsPerSymbol: number;
    rawTrades: number;
    cappedTrades: number;
    trainTrades: number;
    valTrades: number;
    oosTrades: number;
    clusters: number;
    effectiveSampleSize: number;
    grossExpectancyR: number;
    netExpectancy20bpsR: number;
    netExpectancy30bpsR: number;
    grossPf: number;
    netPf20bps: number;
    netPf30bps: number;
    oosNetExpectancy20bpsR: number;
    oosNetPf20bps: number;
    maxDrawdownPct: number;
    clusterCi95: [number, number];
    unadjustedPValue: number;
    bonferroniPValue: number;
    bonferroniThreshold: number;
    statisticallyQualified: boolean;
  };
};

export const DEFAULT_MONITORED_EXPERIMENT_REGISTRY: readonly ExperimentRegistryProfile[] = [
  {
    experimentId: "EXP-08-FORWARD-SHADOW-V1",
    strategyId: "MB-VOLATILITY-01:1h_LONG:EXP-08-COMBINED",
    expectedConfigHash: "b62f70677f206c08",
    expectedState: "RUNNING",
    cronExpression: "2 * * * *",
    cadenceMs: 3_600_000,
    graceWindowMs: 25 * 60_000,
    observationUnit: "HOURLY",
    scriptPath: "scripts/run_forward_shadow_cron.sh",
    minForwardObservationDaysForEval: 30
  },
  {
    experimentId: "EXP-09-HTF-A2-BFG-SHADOW-V1",
    strategyId: "HTF-A2-TREND-PULLBACK-SHORT:4h_SHORT:BFG_SL_MIN15_R6",
    expectedConfigHash: "f97254aabcaeb0b8",
    expectedState: "RUNNING",
    cronExpression: "2 */4 * * *",
    cadenceMs: 4 * 3_600_000,
    graceWindowMs: 30 * 60_000,
    observationUnit: "4H",
    scriptPath: "scripts/run_exp09_forward_shadow_cron.sh",
    minForwardObservationDaysForEval: 30
  },
  {
    experimentId: "EXP-10-SWING-1D-DONCHIAN-SHADOW-V1",
    strategyId: "NX-SWING-1D-DONCHIAN-TREND-V1",
    expectedConfigHash: "6c454019d7daddf2",
    expectedState: "OWNER_APPROVED", // Runtime DB may be RUNNING once owner-activated; overridden by observed/expected registry
    cronExpression: "8 0 * * *",
    cadenceMs: 24 * 3_600_000,
    graceWindowMs: 45 * 60_000,
    observationUnit: "DAILY",
    scriptPath: "scripts/run_exp10_forward_shadow_cron.sh",
    minForwardObservationDaysForEval: 30,
    historicalBaseline: {
      snapshotId: "snap-46d5ca6a3d242516",
      barsPerSymbol: 1097,
      rawTrades: 403,
      cappedTrades: 108,
      trainTrades: 49,
      valTrades: 26,
      oosTrades: 33,
      clusters: 97,
      effectiveSampleSize: 107.2,
      grossExpectancyR: 0.3542284407,
      netExpectancy20bpsR: 0.2791534811,
      netExpectancy30bpsR: 0.2687511968,
      grossPf: 1.624104,
      netPf20bps: 1.4634167,
      netPf30bps: 1.4418033,
      oosNetExpectancy20bpsR: 0.5120306,
      oosNetPf20bps: 1.9429916,
      maxDrawdownPct: 9.0318,
      clusterCi95: [-0.0183, 0.5986],
      unadjustedPValue: 0.038631,
      bonferroniPValue: 0.463576,
      bonferroniThreshold: 0.004167,
      statisticallyQualified: false
    }
  }
];

export type ForwardSignalObservation = {
  signalKey: string;
  instrument: string;
  timeframe: string;
  decision: string;
  outcomeStatus: string;
  evaluationTimestampMs: number;
  candleCloseTimestampMs: number;
  ingestionTimestampMs: number;
  processingTimestampMs: number;
  outcomeResolutionTimestampMs: number | null;
  dataQualityState: string;
  entryPrice: number;
  stopLossPrice: number;
  targetPrice: number;
  realizedNetR: number | null;
  configurationHash: string;
};

export type DailySnapshotObservation = {
  snapshotDateUtc: string;
  configurationHash: string;
  healthySymbols: number;
  missingSymbols: string[];
  openPositions: number;
  closedTrades: number;
  createdAtMs: number;
};

export type ExperimentObservationInput = {
  profile: ExperimentRegistryProfile;
  nowMs: number;
  registered: boolean;
  registrationId: string | null;
  observedState: string | null;
  observedConfigHash: string | null;
  startedAtMs: number | null;
  lastEvaluationAtMs: number | null;
  lastOutcomeAtMs: number | null;
  cronPresent: boolean;
  scriptAvailable: boolean;
  lockPresent?: boolean;
  recentExecutionError?: string | null;
  cronUtcOffsetMinutes?: number;
  signals: readonly ForwardSignalObservation[];
  snapshots: readonly DailySnapshotObservation[];
  previousAssessment?: {
    unresolvedOutcomes: number;
    uniqueObservationDays: number;
    missingSymbolsCount: number;
    executionFailed: boolean;
  } | null;
};

export type DimensionScore = {
  score: number | null;
  status: "PASS" | "WARNING" | "FAIL" | "NOT_APPLICABLE" | "UNKNOWN";
  reasons: string[];
};

export type ExperimentMonitoringAssessment = {
  experimentId: string;
  registrationId: string | null;
  monitoringVersion: typeof EXPERIMENT_MONITORING_VERSION;
  assessedAtUtc: string;
  assessedAtAfricaLagos: string;
  expectedConfigHash: string;
  observedConfigHash: string | null;
  configHashMatches: boolean;
  experimentState: string;
  executionStatus: ExperimentExecutionStatus;
  evidenceQualityStatus: EvidenceQualityStatus;
  cronPresent: boolean;
  scriptAvailable: boolean;
  nextExpectedExecutionUtc: string;
  nextExpectedExecutionAfricaLagos: string;
  lastExecutionUtc: string | null;
  lastValidObservationDateUtc: string | null;
  experimentAgeDays: number;
  uniqueObservationDays: number;
  snapshotCount: number;
  duplicateSnapshotCount: number;
  acceptedSignals: number;
  rejectedSignals: number;
  resolvedOutcomes: number;
  unresolvedOutcomes: number;
  invalidSignalCount: number;
  duplicateSignalCount: number;
  dimensions: {
    operationalIntegrity: DimensionScore;
    marketDataIntegrity: DimensionScore;
    signalEvidenceIntegrity: DimensionScore;
    outcomeIntegrity: DimensionScore;
    statisticalReadiness: DimensionScore;
  };
  statisticalReadiness: {
    readyForResearchReevaluation: boolean;
    statisticallyQualifiedForLive: false;
    requiresFullResearchGateEvaluation: true;
    missingRequirements: string[];
    forwardAcceptedSignals: number;
    forwardResolvedOutcomes: number;
    uniqueForwardObservationDays: number;
    historicalBaseline: ExperimentRegistryProfile["historicalBaseline"] | null;
  };
  degradationAlerts: string[];
  warningCodes: string[];
  findings: string[];
  recommendedAction: string;
  timeline: Array<{
    timestampUtc: string;
    category: "EVALUATION" | "SNAPSHOT" | "SIGNAL" | "OUTCOME" | "WARNING";
    detail: string;
  }>;
};

export function formatUtcIso(ms: number): string {
  return new Date(ms).toISOString();
}

export function formatAfricaLagos(ms: number): string {
  // Africa/Lagos is UTC+1 year-round (WAT, no DST)
  const lagosMs = ms + 3_600_000;
  return new Date(lagosMs).toISOString().replace("Z", "+01:00");
}

export function computeNextScheduledExecutionMs(
  profile: ExperimentRegistryProfile,
  nowMs: number,
  cronUtcOffsetMinutes = 0
): number {
  const offsetMs = cronUtcOffsetMinutes * 60_000;
  const localNowMs = nowMs + offsetMs;
  const d = new Date(localNowMs);
  if (profile.observationUnit === "HOURLY") {
    const nextLocal = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), d.getUTCHours(), 2, 0, 0);
    return (nextLocal > localNowMs ? nextLocal : nextLocal + 3_600_000) - offsetMs;
  }
  if (profile.observationUnit === "4H") {
    const hourBlock = Math.floor(d.getUTCHours() / 4) * 4;
    const nextLocal = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), hourBlock, 2, 0, 0);
    return (nextLocal > localNowMs ? nextLocal : nextLocal + 4 * 3_600_000) - offsetMs;
  }
  // DAILY at 00:08 in cron timezone
  const nextLocal = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), 0, 8, 0, 0);
  return (nextLocal > localNowMs ? nextLocal : nextLocal + 86_400_000) - offsetMs;
}

export function assessExperimentMonitoring(input: ExperimentObservationInput): ExperimentMonitoringAssessment {
  const { profile, nowMs } = input;
  const warnings: string[] = [];
  const findings: string[] = [];
  const degradationAlerts: string[] = [];

  const configHashMatches = input.observedConfigHash === profile.expectedConfigHash;
  if (!input.registered) {
    warnings.push("EXPERIMENT_NOT_REGISTERED");
    findings.push("Experiment record missing from research_forward_experiments.");
  }
  if (!configHashMatches) {
    warnings.push("CONFIGURATION_HASH_MISMATCH");
    findings.push(`Observed hash ${input.observedConfigHash ?? "NULL"} != frozen ${profile.expectedConfigHash}.`);
  }
  if (!input.cronPresent) {
    warnings.push("CRON_SCHEDULE_MISSING");
    findings.push(`Expected cron '${profile.cronExpression}' not found.`);
  }
  if (!input.scriptAvailable) {
    warnings.push("EXECUTION_SCRIPT_MISSING");
    findings.push(`Execution script '${profile.scriptPath}' not found.`);
  }

  // Unique independent forward observation dates (never inflate same-day repeated invocations,
  // and never count failed/invalid/mismatched-config snapshots or invalid signals)
  const uniqueDates = new Set<string>();
  const seenSnapshotDates = new Set<string>();
  let duplicateSnapshotCount = 0;
  for (const s of input.snapshots) {
    if (seenSnapshotDates.has(s.snapshotDateUtc)) duplicateSnapshotCount += 1;
    seenSnapshotDates.add(s.snapshotDateUtc);
    if (
      s.configurationHash === profile.expectedConfigHash &&
      s.healthySymbols > 0 &&
      /^\d{4}-\d{2}-\d{2}$/.test(s.snapshotDateUtc)
    ) {
      uniqueDates.add(s.snapshotDateUtc);
    }
  }

  // Signal & outcome accounting
  const seenSigKeys = new Set<string>();
  let duplicateSignalCount = 0;
  let invalidSignalCount = 0;
  let acceptedSignals = 0;
  let rejectedSignals = 0;
  let resolvedOutcomes = 0;
  let unresolvedOutcomes = 0;
  let staleOrBadDataSignals = 0;

  for (const sig of input.signals) {
    if (seenSigKeys.has(sig.signalKey)) duplicateSignalCount += 1;
    seenSigKeys.add(sig.signalKey);

    const hasValidPrices =
      Number.isFinite(sig.entryPrice) &&
      Number.isFinite(sig.stopLossPrice) &&
      Number.isFinite(sig.targetPrice) &&
      sig.entryPrice > 0 &&
      sig.stopLossPrice > 0 &&
      sig.targetPrice > 0;
    const hasValidTimestamps =
      Number.isFinite(sig.evaluationTimestampMs) &&
      Number.isFinite(sig.candleCloseTimestampMs) &&
      sig.candleCloseTimestampMs > 0 &&
      sig.candleCloseTimestampMs <= sig.evaluationTimestampMs;
    const hasMatchingHash = sig.configurationHash === profile.expectedConfigHash;
    const isSignalValid = hasValidPrices && hasValidTimestamps && hasMatchingHash;
    if (!isSignalValid) {
      invalidSignalCount += 1;
    }

    const hasValidDataQuality =
      sig.dataQualityState === "VALID" ||
      sig.dataQualityState === "COMPLETE" ||
      sig.dataQualityState === "OK" ||
      sig.dataQualityState === "HEALTHY";
    if (!hasValidDataQuality) {
      staleOrBadDataSignals += 1;
    }
    if (isSignalValid && hasValidDataQuality) {
      uniqueDates.add(new Date(sig.candleCloseTimestampMs).toISOString().slice(0, 10));
    }

    if (sig.decision === "ACCEPTED") {
      acceptedSignals += 1;
      if (sig.outcomeStatus === "PENDING_OUTCOME") unresolvedOutcomes += 1;
      else resolvedOutcomes += 1;
    } else {
      rejectedSignals += 1;
    }
  }

  const sortedDates = Array.from(uniqueDates).sort();
  const uniqueObservationDays = sortedDates.length;
  const lastValidObservationDateUtc = sortedDates.length > 0 ? sortedDates[sortedDates.length - 1]! : null;

  // Execution status & schedule compliance
  const nextScheduledMs = computeNextScheduledExecutionMs(profile, nowMs, input.cronUtcOffsetMinutes ?? 0);
  const prevExpectedMs = nextScheduledMs - profile.cadenceMs;
  const lastEvalMs = input.lastEvaluationAtMs;

  let executionStatus: ExperimentExecutionStatus = "UNKNOWN";
  if (!input.registered || !input.observedState) {
    executionStatus = "UNKNOWN";
  } else if (!configHashMatches) {
    executionStatus = "CONFIGURATION_MISMATCH";
  } else if (input.recentExecutionError) {
    executionStatus = "FAILED";
    warnings.push("RECENT_EXECUTION_ERROR");
    findings.push(`Recent execution error: ${input.recentExecutionError}`);
  } else if (input.observedState !== "RUNNING") {
    executionStatus = "EXPECTED_SKIP";
  } else if (lastEvalMs === null) {
    const sinceStart = input.startedAtMs ? nowMs - input.startedAtMs : nowMs - prevExpectedMs;
    executionStatus = sinceStart > profile.graceWindowMs ? "MISSED" : "DELAYED";
  } else {
    const overdue = nowMs - prevExpectedMs > profile.graceWindowMs && lastEvalMs < prevExpectedMs;
    const missedPriorCycle = lastEvalMs < prevExpectedMs - profile.cadenceMs;
    if (missedPriorCycle) {
      executionStatus = "MISSED";
      warnings.push("MISSED_SCHEDULED_EXECUTION");
    } else if (overdue) {
      executionStatus = "DELAYED";
      warnings.push("DELAYED_SCHEDULED_EXECUTION");
    } else if (acceptedSignals > 0) {
      executionStatus = "HEALTHY_WITH_SIGNALS";
    } else {
      executionStatus = "HEALTHY_NO_SIGNALS";
    }
  }

  // Latest snapshot market-data health
  const latestSnap = [...input.snapshots].sort((a, b) => b.snapshotDateUtc.localeCompare(a.snapshotDateUtc))[0] ?? null;
  const missingSymbolsCount = latestSnap ? latestSnap.missingSymbols.length : 0;
  if (missingSymbolsCount >= 4) {
    warnings.push("STALE_OR_MISSING_SYMBOLS");
    findings.push(`${missingSymbolsCount} symbols missing in latest snapshot ${latestSnap?.snapshotDateUtc}.`);
  }
  if (duplicateSnapshotCount > 0) warnings.push("DUPLICATE_SNAPSHOTS_DETECTED");
  if (duplicateSignalCount > 0) warnings.push("DUPLICATE_SIGNALS_DETECTED");
  if (invalidSignalCount > 0) warnings.push("INVALID_SIGNAL_RECORDS");
  if (staleOrBadDataSignals > 0) warnings.push("INVALID_OR_STALE_MARKET_DATA");

  // Degradation checks vs previous assessment
  if (input.previousAssessment) {
    if (unresolvedOutcomes > input.previousAssessment.unresolvedOutcomes + 5) {
      degradationAlerts.push("UNRESOLVED_OUTCOMES_ACCUMULATING");
    }
    if (missingSymbolsCount > input.previousAssessment.missingSymbolsCount && missingSymbolsCount >= 2) {
      degradationAlerts.push("MISSING_SYMBOLS_INCREASING");
    }
    if (executionStatus === "FAILED" && input.previousAssessment.executionFailed) {
      degradationAlerts.push("REPEATED_EXECUTION_FAILURES");
    }
  }

  // 5-dimension scores
  const opScore =
    executionStatus === "HEALTHY_WITH_SIGNALS" || executionStatus === "HEALTHY_NO_SIGNALS"
      ? 100
      : executionStatus === "DELAYED" || executionStatus === "EXPECTED_SKIP"
        ? 70
        : 20;

  const mdReasons: string[] = [];
  let mdScore: number | null = 100;
  let mdStatus: DimensionScore["status"] = "PASS";
  if (input.snapshots.length === 0 && input.signals.length === 0) {
    mdScore = null;
    mdStatus = "UNKNOWN";
    mdReasons.push("No snapshots or signals recorded yet to verify market data coverage");
  } else if (missingSymbolsCount >= 4 || staleOrBadDataSignals > 0) {
    mdScore = 40;
    mdStatus = "FAIL";
    if (missingSymbolsCount >= 4) mdReasons.push(`${missingSymbolsCount} missing symbols in latest snapshot`);
    if (staleOrBadDataSignals > 0) mdReasons.push(`${staleOrBadDataSignals} signal(s) with stale/invalid market data`);
  } else if (missingSymbolsCount > 0) {
    mdScore = 75;
    mdStatus = "WARNING";
    mdReasons.push(`${missingSymbolsCount} missing symbol(s) in latest snapshot`);
  }

  const sigReasons: string[] = [];
  if (invalidSignalCount > 0) sigReasons.push(`${invalidSignalCount} invalid signal record(s)`);
  if (duplicateSignalCount > 0) sigReasons.push(`${duplicateSignalCount} duplicate signal key(s)`);
  const sigScore = invalidSignalCount === 0 && duplicateSignalCount === 0 ? 100 : 50;

  const outReasons: string[] = [];
  let outScore: number | null = null;
  let outStatus: DimensionScore["status"] = "NOT_APPLICABLE";
  if (acceptedSignals === 0) {
    outScore = null;
    outStatus = "NOT_APPLICABLE";
    outReasons.push("No accepted forward signals yet; outcome resolution not applicable.");
  } else if (resolvedOutcomes > 0 || unresolvedOutcomes <= 3) {
    outScore = 100;
    outStatus = "PASS";
  } else if (unresolvedOutcomes <= 8) {
    outScore = 75;
    outStatus = "WARNING";
    outReasons.push(`${unresolvedOutcomes} unresolved accepted signal(s) with 0 resolved outcomes`);
  } else {
    outScore = 50;
    outStatus = "FAIL";
    outReasons.push(`${unresolvedOutcomes} unresolved accepted signal(s) with 0 resolved outcomes`);
  }

  // Statistical readiness (authoritative gates: never conflate operational health with statistical qualification)
  const missingStats: string[] = [];
  if (uniqueObservationDays < profile.minForwardObservationDaysForEval) {
    missingStats.push(`Forward observation days ${uniqueObservationDays} < ${profile.minForwardObservationDaysForEval}`);
  }
  if (resolvedOutcomes < 30) {
    missingStats.push(`Forward resolved OOS outcomes ${resolvedOutcomes} < 30`);
  }
  if (profile.historicalBaseline && !profile.historicalBaseline.statisticallyQualified) {
    missingStats.push(
      `Historical Bonferroni p=${profile.historicalBaseline.bonferroniPValue} > ${profile.historicalBaseline.bonferroniThreshold} & CI crosses zero`
    );
  }
  const statScore = resolvedOutcomes >= 30 && uniqueObservationDays >= profile.minForwardObservationDaysForEval ? 85 : 30;

  // Overall evidence-quality status (critical dimension failures block HEALTHY classification)
  let evidenceQualityStatus: EvidenceQualityStatus = "COLLECTING_EVIDENCE";
  if (!configHashMatches) evidenceQualityStatus = "CONFIGURATION_MISMATCH";
  else if (executionStatus === "FAILED" || executionStatus === "MISSED") evidenceQualityStatus = "FAILED";
  else if (executionStatus === "DELAYED") evidenceQualityStatus = "DELAYED";
  else if ((mdScore !== null && mdScore < 70) || sigScore < 70) evidenceQualityStatus = "DATA_INTEGRITY_WARNING";
  else if (outScore !== null && outScore < 70) evidenceQualityStatus = "OUTCOME_RESOLUTION_WARNING";
  else if (uniqueObservationDays < profile.minForwardObservationDaysForEval || resolvedOutcomes < 30) {
    evidenceQualityStatus = acceptedSignals === 0 && input.snapshots.length > 0 ? "HEALTHY_NO_SIGNALS" : "INSUFFICIENT_EVIDENCE";
  } else {
    evidenceQualityStatus = "HEALTHY";
  }

  const ageDays = input.startedAtMs ? Math.max(0, Math.floor((nowMs - input.startedAtMs) / 86_400_000)) : 0;
  const timeline: ExperimentMonitoringAssessment["timeline"] = [];
  if (input.startedAtMs) {
    timeline.push({ timestampUtc: formatUtcIso(input.startedAtMs), category: "EVALUATION", detail: "Experiment started" });
  }
  for (const s of input.snapshots.slice(0, 14)) {
    timeline.push({
      timestampUtc: formatUtcIso(s.createdAtMs),
      category: "SNAPSHOT",
      detail: `Snapshot ${s.snapshotDateUtc}: healthySymbols=${s.healthySymbols}, missing=${s.missingSymbols.length}, closed=${s.closedTrades}`
    });
  }
  for (const sig of input.signals.slice(0, 20)) {
    timeline.push({
      timestampUtc: formatUtcIso(sig.evaluationTimestampMs),
      category: "SIGNAL",
      detail: `${sig.instrument} ${sig.timeframe} ${sig.decision} (${sig.outcomeStatus})`
    });
    if (sig.outcomeResolutionTimestampMs) {
      timeline.push({
        timestampUtc: formatUtcIso(sig.outcomeResolutionTimestampMs),
        category: "OUTCOME",
        detail: `${sig.instrument} resolved ${sig.outcomeStatus} netR=${sig.realizedNetR ?? "NULL"}`
      });
    }
  }
  timeline.sort((a, b) => b.timestampUtc.localeCompare(a.timestampUtc));

  const recommendedAction =
    warnings.length > 0
      ? `Investigate warnings: ${warnings.join(", ")}`
      : `Continue prospective shadow observation (${uniqueObservationDays}/${profile.minForwardObservationDaysForEval} unique observation days collected).`;

  return {
    experimentId: profile.experimentId,
    registrationId: input.registrationId,
    monitoringVersion: EXPERIMENT_MONITORING_VERSION,
    assessedAtUtc: formatUtcIso(nowMs),
    assessedAtAfricaLagos: formatAfricaLagos(nowMs),
    expectedConfigHash: profile.expectedConfigHash,
    observedConfigHash: input.observedConfigHash,
    configHashMatches,
    experimentState: input.observedState ?? "UNKNOWN",
    executionStatus,
    evidenceQualityStatus,
    cronPresent: input.cronPresent,
    scriptAvailable: input.scriptAvailable,
    nextExpectedExecutionUtc: formatUtcIso(nextScheduledMs),
    nextExpectedExecutionAfricaLagos: formatAfricaLagos(nextScheduledMs),
    lastExecutionUtc: lastEvalMs ? formatUtcIso(lastEvalMs) : null,
    lastValidObservationDateUtc,
    experimentAgeDays: ageDays,
    uniqueObservationDays,
    snapshotCount: input.snapshots.length,
    duplicateSnapshotCount,
    acceptedSignals,
    rejectedSignals,
    resolvedOutcomes,
    unresolvedOutcomes,
    invalidSignalCount,
    duplicateSignalCount,
    dimensions: {
      operationalIntegrity: { score: opScore, status: opScore >= 80 ? "PASS" : opScore >= 60 ? "WARNING" : "FAIL", reasons: findings },
      marketDataIntegrity: { score: mdScore, status: mdStatus, reasons: mdReasons },
      signalEvidenceIntegrity: { score: sigScore, status: sigScore >= 80 ? "PASS" : "FAIL", reasons: sigReasons },
      outcomeIntegrity: { score: outScore, status: outStatus, reasons: outReasons },
      statisticalReadiness: { score: statScore, status: statScore >= 80 ? "PASS" : "WARNING", reasons: missingStats }
    },
    statisticalReadiness: {
      readyForResearchReevaluation: uniqueObservationDays >= profile.minForwardObservationDaysForEval && resolvedOutcomes >= 30,
      statisticallyQualifiedForLive: false,
      requiresFullResearchGateEvaluation: true,
      missingRequirements: missingStats,
      forwardAcceptedSignals: acceptedSignals,
      forwardResolvedOutcomes: resolvedOutcomes,
      uniqueForwardObservationDays: uniqueObservationDays,
      historicalBaseline: profile.historicalBaseline ?? null
    },
    degradationAlerts,
    warningCodes: warnings,
    findings,
    recommendedAction,
    timeline
  };
}

export type DailyExperimentReportPayload = {
  reportDateUtc: string;
  generatedAtUtc: string;
  generatedAtAfricaLagos: string;
  monitoringVersion: typeof EXPERIMENT_MONITORING_VERSION;
  overallStatus: "HEALTHY" | "REVIEW_REQUIRED" | "DEGRADED";
  portfolioSummary: {
    experimentsChecked: number;
    healthyCount: number;
    reviewRequiredCount: number;
    totalExecutionFailures: number;
    totalAcceptedSignalsByExperiment: Record<string, number>;
    totalResolvedOutcomesByExperiment: Record<string, number>;
    totalUnresolvedOutcomesByExperiment: Record<string, number>;
    uniqueObservationDaysByExperiment: Record<string, number>;
    outstandingWarnings: string[];
  };
  assessments: ExperimentMonitoringAssessment[];
  ownerAttention: string[];
  nextCheckUtc: string;
  reportText: string;
};

export function buildDailyExperimentReport(
  assessments: readonly ExperimentMonitoringAssessment[],
  nowMs: number
): DailyExperimentReportPayload {
  const reportDateUtc = new Date(nowMs).toISOString().slice(0, 10);
  const failures = assessments.filter((a) => a.executionStatus === "FAILED" || a.executionStatus === "MISSED").length;
  const reviewRequired = assessments.filter((a) => a.warningCodes.length > 0 || a.degradationAlerts.length > 0).length;
  const healthyCount = assessments.length - reviewRequired;
  const overallStatus = failures > 0 ? "DEGRADED" : reviewRequired > 0 ? "REVIEW_REQUIRED" : "HEALTHY";

  const ownerAttention: string[] = [];
  for (const a of assessments) {
    if (a.warningCodes.length > 0 || a.degradationAlerts.length > 0) {
      ownerAttention.push(`${a.experimentId}: ${[...a.warningCodes, ...a.degradationAlerts].join(", ")}`);
    }
  }

  const lines: string[] = [
    "SIGNAL ENGINE DAILY EXPERIMENT REPORT",
    "",
    `Report date (UTC): ${reportDateUtc}`,
    `Generation timestamp (UTC): ${formatUtcIso(nowMs)}`,
    `Generation timestamp (Africa/Lagos): ${formatAfricaLagos(nowMs)}`,
    `Monitoring system version: ${EXPERIMENT_MONITORING_VERSION}`,
    ""
  ];

  for (const a of assessments) {
    lines.push(
      a.experimentId,
      `- Operational status: ${a.executionStatus} (state=${a.experimentState})`,
      `- Configuration integrity: ${a.configHashMatches ? "VERIFIED" : "MISMATCH"} (${a.observedConfigHash ?? "NULL"})`,
      `- Latest valid observation: ${a.lastValidObservationDateUtc ?? "NONE"}`,
      `- Unique observation days: ${a.uniqueObservationDays}`,
      `- Snapshots: ${a.snapshotCount} (duplicates=${a.duplicateSnapshotCount})`,
      `- Accepted signals: ${a.acceptedSignals}`,
      `- Rejected signals: ${a.rejectedSignals}`,
      `- Unresolved outcomes: ${a.unresolvedOutcomes}`,
      `- Resolved outcomes: ${a.resolvedOutcomes}`,
      `- Evidence quality: ${a.evidenceQualityStatus}`,
      `- Warnings: ${a.warningCodes.length ? a.warningCodes.join(", ") : "NONE"}`,
      `- Recommended action: ${a.recommendedAction}`,
      ""
    );
  }

  const nextCheckUtc = formatUtcIso(nowMs + 2 * 3_600_000);
  lines.push(
    "PORTFOLIO SUMMARY",
    `- Overall monitoring status: ${overallStatus}`,
    `- Total execution failures/misses: ${failures}`,
    `- Experiments requiring review: ${reviewRequired}`,
    `- Statistical readiness: Prospective evidence still accumulating (no live-qualified experiment)`,
    `- Outstanding warnings: ${ownerAttention.length ? ownerAttention.join(" | ") : "NONE"}`,
    "",
    "OWNER ATTENTION",
    ...(ownerAttention.length ? ownerAttention.map((x) => `- ${x}`) : ["- No urgent operational intervention required."]),
    "",
    "NEXT CHECK",
    `- ${nextCheckUtc}`
  );

  return {
    reportDateUtc,
    generatedAtUtc: formatUtcIso(nowMs),
    generatedAtAfricaLagos: formatAfricaLagos(nowMs),
    monitoringVersion: EXPERIMENT_MONITORING_VERSION,
    overallStatus,
    portfolioSummary: {
      experimentsChecked: assessments.length,
      healthyCount,
      reviewRequiredCount: reviewRequired,
      totalExecutionFailures: failures,
      totalAcceptedSignalsByExperiment: Object.fromEntries(assessments.map((a) => [a.experimentId, a.acceptedSignals])),
      totalResolvedOutcomesByExperiment: Object.fromEntries(assessments.map((a) => [a.experimentId, a.resolvedOutcomes])),
      totalUnresolvedOutcomesByExperiment: Object.fromEntries(assessments.map((a) => [a.experimentId, a.unresolvedOutcomes])),
      uniqueObservationDaysByExperiment: Object.fromEntries(assessments.map((a) => [a.experimentId, a.uniqueObservationDays])),
      outstandingWarnings: ownerAttention
    },
    assessments: [...assessments],
    ownerAttention,
    nextCheckUtc,
    reportText: lines.join("\n")
  };
}
