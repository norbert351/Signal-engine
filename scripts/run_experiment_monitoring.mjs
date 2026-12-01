/**
 * Lightweight Experiment Monitoring & Evidence Quality Intelligence Runner.
 * - Read-only wrt EXP-08, EXP-09, EXP-10 execution and evidence.
 * - Never sends Telegram messages, never modifies strategies, never runs backtests.
 */
import { execSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import {
  assessExperimentMonitoring,
  buildDailyExperimentReport,
  DEFAULT_MONITORED_EXPERIMENT_REGISTRY,
  EXPERIMENT_MONITORING_VERSION
} from "../packages/core/dist/index.js";

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const LOCK_FILE = "/tmp/se-experiment-monitoring.lock";
const OUT_DIR = path.join(ROOT, "research", "experiment_monitoring");

function readCrontabLines() {
  try {
    return execSync("crontab -l", { encoding: "utf8" })
      .split("\n")
      .map((l) => l.trim())
      .filter((l) => l && !l.startsWith("#"));
  } catch {
    return [];
  }
}

function sanitizeErrorMessage(err) {
  const raw = err instanceof Error ? err.message : String(err);
  return raw
    .replace(/postgres(?:ql)?:\/\/[^\s'"]+/gi, "postgresql://[REDACTED]")
    .replace(/(password|passwd|secret|token|apikey|api_key)\s*[:=]\s*[^\s,;'"&]+/gi, "$1=[REDACTED]");
}

export async function runExperimentMonitoring(options = {}) {
  const nowMs = options.nowMs ?? Date.now();
  const triggerSource = options.triggerSource ?? "scheduled_cron";
  const cronLines = options.cronLines ?? readCrontabLines();
  const hourBucket = new Date(nowMs).toISOString().slice(0, 13); // idempotent per UTC hour bucket
  const runKey = options.runKey ?? `mon:${EXPERIMENT_MONITORING_VERSION}:${hourBucket}:${triggerSource}`;
  const reportDateUtc = new Date(nowMs).toISOString().slice(0, 10);
  const cronUtcOffsetMinutes = options.cronUtcOffsetMinutes ?? -new Date(nowMs).getTimezoneOffset();
  let deps = options.deps ?? null;
  let dbSql = null;
  if (!deps) {
    const monUrl = process.env.MONITORING_DATABASE_URL?.trim();
    if (!monUrl) {
      return {
        persisted: false,
        persistenceStatus: "CONFIGURATION_ERROR",
        runId: null,
        existingRunId: null,
        runKey,
        overallStatus: "CONFIGURATION_ERROR",
        experimentsChecked: 0,
        reportDateUtc,
        error: "MONITORING_DATABASE_URL is required for experiment monitoring (never falls back to DATABASE_URL)."
      };
    }
    process.env.DATABASE_URL = monUrl;
    const dbMod = await import("../packages/database/dist/index.js");
    dbSql = dbMod.sql;
    deps = {
      getForwardExperimentDb: dbMod.getForwardExperimentDb,
      listForwardSignalsDb: dbMod.listForwardSignalsDb,
      listForwardDailySnapshotsDb: dbMod.listForwardDailySnapshotsDb,
      listExperimentAssessmentsDb: dbMod.listExperimentAssessmentsDb,
      insertMonitoringRunIdempotentDb: dbMod.insertMonitoringRunIdempotentDb,
      upsertMonitoringDailyReportDb: dbMod.upsertMonitoringDailyReportDb,
      outDir: OUT_DIR
    };
  } else {
    deps = { outDir: OUT_DIR, ...deps };
  }

  const assessments = [];
  try {
    for (const profile of DEFAULT_MONITORED_EXPERIMENT_REGISTRY) {
      const [exp, signals, snapshots, prevRows] = await Promise.all([
        deps.getForwardExperimentDb(profile.experimentId),
        deps.listForwardSignalsDb(profile.experimentId, 500),
        deps.listForwardDailySnapshotsDb(profile.experimentId, 180),
        deps.listExperimentAssessmentsDb(profile.experimentId, 1)
      ]);

      const cronPresent = cronLines.some((l) => l.includes(profile.scriptPath));
      const scriptAvailable = fs.existsSync(path.join(ROOT, profile.scriptPath));

    const mappedSignals = signals.map((s) => ({
      signalKey: s.signalKey,
      instrument: s.instrument,
      timeframe: s.timeframe,
      decision: s.decision,
      outcomeStatus: s.outcomeStatus,
      evaluationTimestampMs: new Date(s.evaluationTimestamp).getTime(),
      candleCloseTimestampMs: new Date(s.candleCloseTimestamp).getTime(),
      ingestionTimestampMs: new Date(s.ingestionTimestamp).getTime(),
      processingTimestampMs: new Date(s.processingTimestamp).getTime(),
      outcomeResolutionTimestampMs: s.outcomeResolutionTimestamp ? new Date(s.outcomeResolutionTimestamp).getTime() : null,
      dataQualityState: s.dataQualityState,
      entryPrice: Number(s.entryPrice),
      stopLossPrice: Number(s.stopLossPrice),
      targetPrice: Number(s.targetPrice),
      realizedNetR: s.realizedNetR !== null && s.realizedNetR !== undefined ? Number(s.realizedNetR) : null,
      configurationHash: s.configurationHash
    }));

    const mappedSnapshots = snapshots.map((sn) => ({
      snapshotDateUtc: sn.snapshotDateUtc,
      configurationHash: sn.configurationHash,
      healthySymbols: sn.healthySymbols,
      missingSymbols: Array.isArray(sn.missingSymbols) ? sn.missingSymbols : [],
      openPositions: sn.openPositions,
      closedTrades: sn.closedTrades,
      createdAtMs: new Date(sn.createdAt).getTime()
    }));

    const prev = prevRows[0]
      ? {
          unresolvedOutcomes: prevRows[0].unresolvedOutcomes,
          uniqueObservationDays: prevRows[0].uniqueObservationDays,
          missingSymbolsCount: mappedSnapshots[1]?.missingSymbols.length ?? mappedSnapshots[0]?.missingSymbols.length ?? 0,
          executionFailed:
            prevRows[0].operationalStatus === "FAILED" || prevRows[0].operationalStatus === "MISSED"
        }
      : null;

      assessments.push(
        assessExperimentMonitoring({
          profile,
          nowMs,
          registered: Boolean(exp),
          registrationId: exp?.id ?? null,
          observedState: exp?.state ?? null,
          observedConfigHash: exp?.configurationHash ?? null,
          startedAtMs: exp?.startedAt ? new Date(exp.startedAt).getTime() : null,
          lastEvaluationAtMs: exp?.lastEvaluationAt ? new Date(exp.lastEvaluationAt).getTime() : null,
          lastOutcomeAtMs: exp?.lastOutcomeAt ? new Date(exp.lastOutcomeAt).getTime() : null,
          cronPresent,
          scriptAvailable,
          cronUtcOffsetMinutes,
          signals: mappedSignals,
          snapshots: mappedSnapshots,
          previousAssessment: prev
        })
      );
    }
  } catch (err) {
    return {
      persisted: false,
      persistenceStatus: "READ_FAILURE",
      runId: null,
      existingRunId: null,
      runKey,
      overallStatus: "READ_FAILURE",
      experimentsChecked: 0,
      reportDateUtc,
      error: sanitizeErrorMessage(err)
    };
  }

  const report = buildDailyExperimentReport(assessments, nowMs);

  let persistedRun;
  try {
    persistedRun = await deps.insertMonitoringRunIdempotentDb({
      runKey,
      monitoringVersion: EXPERIMENT_MONITORING_VERSION,
      triggerSource,
      overallStatus: report.overallStatus,
      experimentsChecked: assessments.length,
      healthyCount: report.portfolioSummary.healthyCount,
      reviewRequiredCount: report.portfolioSummary.reviewRequiredCount,
      summary: report.portfolioSummary,
      assessments: assessments.map((a) => ({
        experimentId: a.experimentId,
        registrationId: a.registrationId,
        expectedConfigHash: a.expectedConfigHash,
        observedConfigHash: a.observedConfigHash,
        experimentState: a.experimentState,
        operationalStatus: a.executionStatus,
        evidenceQualityStatus: a.evidenceQualityStatus,
        uniqueObservationDays: a.uniqueObservationDays,
        snapshotCount: a.snapshotCount,
        acceptedSignals: a.acceptedSignals,
        rejectedSignals: a.rejectedSignals,
        resolvedOutcomes: a.resolvedOutcomes,
        unresolvedOutcomes: a.unresolvedOutcomes,
        dimensions: a.dimensions,
        findings: a.findings,
        warningCodes: a.warningCodes
      }))
    });

    if (!persistedRun.inserted && !persistedRun.existingRunId) {
      throw new Error(`Monitoring run neither inserted nor found for runKey=${runKey}`);
    }

    await deps.upsertMonitoringDailyReportDb({
      reportDateUtc: report.reportDateUtc,
      monitoringVersion: EXPERIMENT_MONITORING_VERSION,
      overallStatus: report.overallStatus,
      reportText: report.reportText,
      reportPayload: report
    });
  } catch (err) {
    return {
      persisted: false,
      persistenceStatus: "PERSISTENCE_FAILURE",
      runId: null,
      existingRunId: null,
      runKey,
      overallStatus: "PERSISTENCE_FAILURE",
      experimentsChecked: assessments.length,
      reportDateUtc: report.reportDateUtc,
      error: sanitizeErrorMessage(err)
    };
  }

  fs.mkdirSync(deps.outDir, { recursive: true });
  fs.writeFileSync(path.join(deps.outDir, "latest_monitoring_report.json"), JSON.stringify(report, null, 2) + "\n");

  const persistenceStatus = persistedRun.inserted ? "PERSISTED" : "IDEMPOTENT_DUPLICATE";
  return {
    persisted: persistedRun.inserted,
    persistenceStatus,
    runId: persistedRun.runId ?? persistedRun.existingRunId ?? null,
    existingRunId: persistedRun.existingRunId ?? null,
    runKey,
    overallStatus: report.overallStatus,
    experimentsChecked: assessments.length,
    reportDateUtc: report.reportDateUtc,
    _dbSql: dbSql
  };
}

const isCli = process.argv[1]?.endsWith("run_experiment_monitoring.mjs");
if (isCli) {
  let acquired = false;
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      fs.writeFileSync(LOCK_FILE, String(process.pid), { flag: "wx" });
      acquired = true;
      break;
    } catch (err) {
      if (err && err.code !== "EEXIST") throw err;
      let alive = false;
      try {
        const pid = Number(fs.readFileSync(LOCK_FILE, "utf8").trim());
        if (Number.isInteger(pid) && pid > 0) {
          process.kill(pid, 0);
          alive = true;
        }
      } catch {
        alive = false;
      }
      if (alive) {
        console.log("Experiment monitoring lock active; skipping concurrent run.");
        process.exit(0);
      }
      try {
        fs.unlinkSync(LOCK_FILE);
      } catch {
        // another process removed or replaced it; retry once
      }
    }
  }
  if (!acquired) {
    console.log("Experiment monitoring lock busy; skipping concurrent run.");
    process.exit(0);
  }
  try {
    const res = await runExperimentMonitoring({ triggerSource: process.env.MONITOR_TRIGGER ?? "scheduled_cron" });
    const { _dbSql, ...publicRes } = res;
    console.log(JSON.stringify(publicRes));
    if (
      res.persistenceStatus === "PERSISTENCE_FAILURE" ||
      res.persistenceStatus === "READ_FAILURE" ||
      res.persistenceStatus === "CONFIGURATION_ERROR"
    ) {
      process.exitCode = 1;
    }
    if (_dbSql) await _dbSql.end();
  } finally {
    if (fs.existsSync(LOCK_FILE)) fs.unlinkSync(LOCK_FILE);
  }
}
