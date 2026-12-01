import { describe, expect, it } from "vitest";
import {
  assessExperimentMonitoring,
  buildDailyExperimentReport,
  DEFAULT_MONITORED_EXPERIMENT_REGISTRY,
  formatAfricaLagos
} from "./experiment-monitoring.js";

describe("Experiment Monitoring & Evidence Quality Intelligence", () => {
  const exp10Profile = DEFAULT_MONITORED_EXPERIMENT_REGISTRY.find(
    (e) => e.experimentId === "EXP-10-SWING-1D-DONCHIAN-SHADOW-V1"
  )!;

  it("counts unique observation dates without inflating repeated same-day invocations", () => {
    const nowMs = Date.UTC(2026, 11, 1, 12, 0, 0);
    const assess = assessExperimentMonitoring({
      profile: exp10Profile,
      nowMs,
      registered: true,
      registrationId: "dfdd60ad-f318-4641-9154-27affa04d385",
      observedState: "RUNNING",
      observedConfigHash: "6c454019d7daddf2",
      startedAtMs: Date.UTC(2026, 11, 1, 10, 54, 24),
      lastEvaluationAtMs: Date.UTC(2026, 11, 1, 10, 54, 48),
      lastOutcomeAtMs: null,
      cronPresent: true,
      scriptAvailable: true,
      signals: [],
      snapshots: [
        {
          snapshotDateUtc: "2026-12-01",
          configurationHash: "6c454019d7daddf2",
          healthySymbols: 17,
          missingSymbols: [],
          openPositions: 0,
          closedTrades: 0,
          createdAtMs: Date.UTC(2026, 11, 1, 10, 54, 46)
        },
        // Duplicate same-date snapshot attempt must NOT inflate uniqueObservationDays
        {
          snapshotDateUtc: "2026-12-01",
          configurationHash: "6c454019d7daddf2",
          healthySymbols: 18,
          missingSymbols: [],
          openPositions: 0,
          closedTrades: 0,
          createdAtMs: Date.UTC(2026, 11, 1, 10, 54, 53)
        }
      ]
    });

    expect(assess.uniqueObservationDays).toBe(1);
    expect(assess.duplicateSnapshotCount).toBe(1);
    expect(assess.executionStatus).toBe("HEALTHY_NO_SIGNALS");
    expect(assess.evidenceQualityStatus).toBe("HEALTHY_NO_SIGNALS");
    expect(assess.statisticalReadiness.statisticallyQualifiedForLive).toBe(false);
    expect(assess.statisticalReadiness.historicalBaseline?.netExpectancy20bpsR).toBe(0.2791534811);
    expect(formatAfricaLagos(Date.UTC(2026, 11, 1, 0, 8, 0))).toBe("2026-12-01T01:08:00.000+01:00");
  });

  it("detects configuration hash mismatch, missed execution, and generates deterministic daily report", () => {
    const nowMs = Date.UTC(2026, 11, 2, 12, 0, 0);
    const bad = assessExperimentMonitoring({
      profile: exp10Profile,
      nowMs,
      registered: true,
      registrationId: "dfdd60ad",
      observedState: "RUNNING",
      observedConfigHash: "tampered_hash",
      startedAtMs: Date.UTC(2026, 11, 1, 0, 0, 0),
      lastEvaluationAtMs: Date.UTC(2026, 11, 1, 0, 10, 0),
      lastOutcomeAtMs: null,
      cronPresent: false,
      scriptAvailable: true,
      signals: [],
      snapshots: []
    });

    expect(bad.configHashMatches).toBe(false);
    expect(bad.executionStatus).toBe("CONFIGURATION_MISMATCH");
    expect(bad.evidenceQualityStatus).toBe("CONFIGURATION_MISMATCH");
    expect(bad.warningCodes).toContain("CONFIGURATION_HASH_MISMATCH");
    expect(bad.warningCodes).toContain("CRON_SCHEDULE_MISSING");

    const report = buildDailyExperimentReport([bad], nowMs);
    expect(report.overallStatus).toBe("REVIEW_REQUIRED");
    expect(report.reportText).toContain("SIGNAL ENGINE DAILY EXPERIMENT REPORT");
    expect(report.reportText).toContain("CONFIGURATION_HASH_MISMATCH");
  });

  it("detects delayed vs missed execution, failed execution, duplicate signals, invalid OHLC/timestamps, and outcome degradation", () => {
    const exp08Profile = DEFAULT_MONITORED_EXPERIMENT_REGISTRY.find(
      (e) => e.experimentId === "EXP-08-FORWARD-SHADOW-V1"
    )!;
    const nowMs = Date.UTC(2026, 11, 1, 14, 0, 0);

    // Delayed execution: lastEvaluationAtMs > cadenceMs + graceWindowMs (1h + 25m = 85m), but <= 2 * cadenceMs + graceWindowMs (145m)
    const delayed = assessExperimentMonitoring({
      profile: exp08Profile,
      nowMs,
      registered: true,
      registrationId: "exp08-reg",
      observedState: "RUNNING",
      observedConfigHash: exp08Profile.expectedConfigHash,
      startedAtMs: nowMs - 5 * 24 * 3_600_000,
      lastEvaluationAtMs: nowMs - 100 * 60_000, // 100m ago -> DELAYED
      lastOutcomeAtMs: nowMs - 100 * 60_000,
      cronPresent: true,
      scriptAvailable: true,
      signals: [],
      snapshots: []
    });
    expect(delayed.executionStatus).toBe("DELAYED");
    expect(delayed.evidenceQualityStatus).toBe("DELAYED");

    // Missed execution: lastEvaluationAtMs skipped at least one full prior cadence
    const missed = assessExperimentMonitoring({
      profile: exp08Profile,
      nowMs,
      registered: true,
      registrationId: "exp08-reg",
      observedState: "RUNNING",
      observedConfigHash: exp08Profile.expectedConfigHash,
      startedAtMs: nowMs - 5 * 24 * 3_600_000,
      lastEvaluationAtMs: nowMs - 3 * 3_600_000, // 3h ago -> MISSED
      lastOutcomeAtMs: null,
      cronPresent: true,
      scriptAvailable: true,
      signals: [],
      snapshots: []
    });
    expect(missed.executionStatus).toBe("MISSED");
    expect(missed.evidenceQualityStatus).toBe("FAILED");
    expect(missed.warningCodes).toContain("MISSED_SCHEDULED_EXECUTION");

    // Failed execution
    const failed = assessExperimentMonitoring({
      profile: exp08Profile,
      nowMs,
      registered: true,
      registrationId: "exp08-reg",
      observedState: "RUNNING",
      observedConfigHash: exp08Profile.expectedConfigHash,
      startedAtMs: nowMs - 5 * 24 * 3_600_000,
      lastEvaluationAtMs: nowMs - 20 * 60_000,
      lastOutcomeAtMs: null,
      cronPresent: true,
      scriptAvailable: true,
      recentExecutionError: "DB connection timeout",
      signals: [],
      snapshots: []
    });
    expect(failed.executionStatus).toBe("FAILED");
    expect(failed.evidenceQualityStatus).toBe("FAILED");
    expect(failed.warningCodes).toContain("RECENT_EXECUTION_ERROR");

    // Duplicate signals, invalid OHLC/timestamps, and unresolved outcome accumulation degradation
    const corrupted = assessExperimentMonitoring({
      profile: exp08Profile,
      nowMs,
      registered: true,
      registrationId: "exp08-reg",
      observedState: "RUNNING",
      observedConfigHash: exp08Profile.expectedConfigHash,
      startedAtMs: nowMs - 5 * 24 * 3_600_000,
      lastEvaluationAtMs: nowMs - 15 * 60_000,
      lastOutcomeAtMs: null,
      cronPresent: true,
      scriptAvailable: true,
      previousAssessment: {
        unresolvedOutcomes: 1,
        uniqueObservationDays: 1,
        missingSymbolsCount: 0,
        executionFailed: false
      },
      signals: [
        {
          signalKey: "dup-key",
          instrument: "BTCUSDT",
          timeframe: "1h",
          decision: "ACCEPTED",
          outcomeStatus: "PENDING_OUTCOME",
          evaluationTimestampMs: nowMs - 20 * 60_000,
          candleCloseTimestampMs: nowMs - 10 * 60_000, // invalid: close after evaluation!
          ingestionTimestampMs: nowMs - 20 * 60_000,
          processingTimestampMs: nowMs - 20 * 60_000,
          outcomeResolutionTimestampMs: null,
          dataQualityState: "CORRUPT",
          entryPrice: -100, // invalid OHLC/price
          stopLossPrice: 90,
          targetPrice: 120,
          realizedNetR: null,
          configurationHash: exp08Profile.expectedConfigHash
        },
        {
          signalKey: "dup-key", // duplicate!
          instrument: "BTCUSDT",
          timeframe: "1h",
          decision: "ACCEPTED",
          outcomeStatus: "PENDING_OUTCOME",
          evaluationTimestampMs: nowMs - 15 * 60_000,
          candleCloseTimestampMs: nowMs - 30 * 60_000,
          ingestionTimestampMs: nowMs - 15 * 60_000,
          processingTimestampMs: nowMs - 15 * 60_000,
          outcomeResolutionTimestampMs: null,
          dataQualityState: "HEALTHY",
          entryPrice: 100,
          stopLossPrice: 95,
          targetPrice: 110,
          realizedNetR: null,
          configurationHash: exp08Profile.expectedConfigHash
        },
        ...Array.from({ length: 6 }, (_, idx) => ({
          signalKey: `pending-${idx}`,
          instrument: "ETHUSDT",
          timeframe: "1h",
          decision: "ACCEPTED",
          outcomeStatus: "PENDING_OUTCOME",
          evaluationTimestampMs: nowMs - (25 + idx) * 60_000,
          candleCloseTimestampMs: nowMs - (40 + idx) * 60_000,
          ingestionTimestampMs: nowMs - (25 + idx) * 60_000,
          processingTimestampMs: nowMs - (25 + idx) * 60_000,
          outcomeResolutionTimestampMs: null,
          dataQualityState: "HEALTHY",
          entryPrice: 3000,
          stopLossPrice: 2900,
          targetPrice: 3200,
          realizedNetR: null,
          configurationHash: exp08Profile.expectedConfigHash
        }))
      ],
      snapshots: []
    });
    expect(corrupted.duplicateSignalCount).toBe(1);
    expect(corrupted.invalidSignalCount).toBe(1);
    expect(corrupted.warningCodes).toContain("DUPLICATE_SIGNALS_DETECTED");
    expect(corrupted.warningCodes).toContain("INVALID_SIGNAL_RECORDS");
    expect(corrupted.degradationAlerts).toContain("UNRESOLVED_OUTCOMES_ACCUMULATING");
    expect(corrupted.dimensions.signalEvidenceIntegrity.status).toBe("FAIL");
  });

  it("unlocks READY_FOR_CLUSTER_VALIDATION only after >=30 unique days and >=30 resolved signals while keeping inputs immutable", () => {
    const nowMs = Date.UTC(2026, 11, 31, 1, 0, 0);
    const snapshots = Array.from({ length: 30 }, (_, i) => {
      const dayMs = Date.UTC(2026, 11, 1 + i, 0, 8, 0);
      return {
        snapshotDateUtc: new Date(dayMs).toISOString().slice(0, 10),
        configurationHash: exp10Profile.expectedConfigHash,
        healthySymbols: 18,
        missingSymbols: [],
        openPositions: 0,
        closedTrades: i,
        createdAtMs: dayMs
      };
    });
    const signals = Array.from({ length: 30 }, (_, i) => {
      const t = Date.UTC(2026, 11, 1 + i, 0, 8, 0);
      return {
        signalKey: `sig-${i}`,
        instrument: "BTCUSDT",
        timeframe: "1d",
        decision: "ACCEPTED",
        outcomeStatus: i % 2 === 0 ? "TARGET_1_HIT" : "STOP_LOSS_HIT",
        evaluationTimestampMs: t,
        candleCloseTimestampMs: t - 60_000,
        ingestionTimestampMs: t,
        processingTimestampMs: t,
        outcomeResolutionTimestampMs: t + 12 * 3_600_000,
        dataQualityState: "HEALTHY",
        entryPrice: 90000,
        stopLossPrice: 88000,
        targetPrice: 94000,
        realizedNetR: i % 2 === 0 ? 1.8 : -1.0,
        configurationHash: exp10Profile.expectedConfigHash
      };
    });

    const inputSnapshotCopy = JSON.stringify({ snapshots, signals });
    const ready = assessExperimentMonitoring({
      profile: exp10Profile,
      nowMs,
      registered: true,
      registrationId: "exp10-reg",
      observedState: "RUNNING",
      observedConfigHash: exp10Profile.expectedConfigHash,
      startedAtMs: Date.UTC(2026, 11, 1, 0, 0, 0),
      lastEvaluationAtMs: nowMs - 5 * 60_000,
      lastOutcomeAtMs: nowMs - 5 * 60_000,
      cronPresent: true,
      scriptAvailable: true,
      signals,
      snapshots
    });

    expect(ready.uniqueObservationDays).toBe(30);
    expect(ready.resolvedOutcomes).toBe(30);
    expect(ready.statisticalReadiness.readyForResearchReevaluation).toBe(true);
    expect(ready.statisticalReadiness.statisticallyQualifiedForLive).toBe(false);
    expect(ready.statisticalReadiness.historicalBaseline?.netExpectancy20bpsR).toBe(0.2791534811);
    expect(JSON.stringify({ snapshots, signals })).toBe(inputSnapshotCopy);
  });
});
