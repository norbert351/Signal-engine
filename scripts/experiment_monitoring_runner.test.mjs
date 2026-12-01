import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";

const HAS_REAL_DB = Boolean(process.env.MONITORING_DATABASE_URL || process.env.DATABASE_URL);
const REAL_DB_URL = process.env.MONITORING_DATABASE_URL || process.env.DATABASE_URL || "";

const { runExperimentMonitoring } = await import("./run_experiment_monitoring.mjs");

const NOW_MS = Date.UTC(2026, 11, 1, 15, 15, 0);

function makeHealthyDeps(overrides = {}) {
  const outDir = fs.mkdtempSync(path.join(os.tmpdir(), "se-mon-test-"));
  return {
    getForwardExperimentDb: async (id) => ({
      id: `reg-${id}`,
      experimentId: id,
      state: "RUNNING",
      configurationHash:
        id === "EXP-08-FORWARD-SHADOW-V1"
          ? "b62f70677f206c08"
          : id === "EXP-09-HTF-A2-BFG-SHADOW-V1"
            ? "f97254aabcaeb0b8"
            : "6c454019d7daddf2",
      startedAt: new Date(NOW_MS - 86_400_000),
      lastEvaluationAt: new Date(NOW_MS - 10 * 60_000),
      lastOutcomeAt: null
    }),
    listForwardSignalsDb: async () => [],
    listForwardDailySnapshotsDb: async () => [],
    listExperimentAssessmentsDb: async () => [],
    insertMonitoringRunIdempotentDb: async (input) => ({
      inserted: true,
      reason: "INSERTED",
      runId: "run-mock-1",
      existingRunId: "run-mock-1",
      runKey: input.runKey
    }),
    upsertMonitoringDailyReportDb: async () => ({ id: "rep-mock-1" }),
    outDir,
    ...overrides
  };
}

test("returns READ_FAILURE and redacts credentials when initial SELECT fails", async () => {
  const deps = makeHealthyDeps({
    getForwardExperimentDb: async () => {
      throw new Error("connect ECONNREFUSED postgresql://secretuser:supersecret@127.0.0.1:5432/db");
    }
  });
  const res = await runExperimentMonitoring({ nowMs: NOW_MS, triggerSource: "unit_read_fail", deps });
  assert.equal(res.persisted, false);
  assert.equal(res.persistenceStatus, "READ_FAILURE");
  assert.equal(res.overallStatus, "READ_FAILURE");
  assert.equal(res.runId, null);
  assert.match(res.error, /postgresql:\/\/\[REDACTED\]/);
  assert.doesNotMatch(res.error, /supersecret/);
});

test("returns PERSISTENCE_FAILURE when INSERT fails after successful SELECT", async () => {
  const deps = makeHealthyDeps({
    insertMonitoringRunIdempotentDb: async () => {
      throw new Error("insert into research_monitoring_runs failed");
    }
  });
  const res = await runExperimentMonitoring({ nowMs: NOW_MS, triggerSource: "unit_insert_fail", deps });
  assert.equal(res.persisted, false);
  assert.equal(res.persistenceStatus, "PERSISTENCE_FAILURE");
  assert.equal(res.overallStatus, "PERSISTENCE_FAILURE");
  assert.equal(res.runId, null);
});

test("returns PERSISTENCE_FAILURE when daily report upsert fails", async () => {
  const deps = makeHealthyDeps({
    upsertMonitoringDailyReportDb: async () => {
      throw new Error("connection terminated unexpectedly during daily report upsert");
    }
  });
  const res = await runExperimentMonitoring({ nowMs: NOW_MS, triggerSource: "unit_report_fail", deps });
  assert.equal(res.persisted, false);
  assert.equal(res.persistenceStatus, "PERSISTENCE_FAILURE");
  assert.equal(res.overallStatus, "PERSISTENCE_FAILURE");
});

test("transaction rollback leaves zero partial monitoring rows and allows retry with same runKey", async () => {
  if (!HAS_REAL_DB) return;
  process.env.DATABASE_URL = REAL_DB_URL;
  const { insertMonitoringRunIdempotentDb, sql } = await import("../packages/database/dist/index.js");

  const runKey = `mon:exp-mon-v1:2026-12-01T15:tx_rollback_${Date.now()}`;
  const depsFailAssessment = makeHealthyDeps({
    insertMonitoringRunIdempotentDb: async (input) => {
      // Simulate transaction failure while persisting the 2nd assessment (null violation rolls back run)
      return insertMonitoringRunIdempotentDb({
        ...input,
        assessments: [
          input.assessments[0],
          { ...input.assessments[1], experimentId: null }
        ]
      });
    }
  });

  const failedRes = await runExperimentMonitoring({ nowMs: NOW_MS, runKey, triggerSource: "tx_rollback_test", deps: depsFailAssessment });
  assert.equal(failedRes.persisted, false);
  assert.equal(failedRes.persistenceStatus, "PERSISTENCE_FAILURE");
  assert.equal(failedRes.overallStatus, "PERSISTENCE_FAILURE");

  const partialRuns = await sql`SELECT id FROM research_monitoring_runs WHERE run_key = ${runKey}`;
  assert.equal(partialRuns.length, 0, "rolled-back transaction must leave zero partial monitoring runs");

  // Retry with the exact same runKey succeeds cleanly
  const depsOk = makeHealthyDeps({ insertMonitoringRunIdempotentDb });
  const retryRes = await runExperimentMonitoring({ nowMs: NOW_MS, runKey, triggerSource: "tx_rollback_test", deps: depsOk });
  assert.equal(retryRes.persisted, true);
  assert.equal(retryRes.persistenceStatus, "PERSISTED");
  assert.ok(retryRes.runId);

  // Duplicate with same runKey returns IDEMPOTENT_DUPLICATE with original existingRunId
  const dupRes = await runExperimentMonitoring({ nowMs: NOW_MS, runKey, triggerSource: "tx_rollback_test", deps: depsOk });
  assert.equal(dupRes.persisted, false);
  assert.equal(dupRes.persistenceStatus, "IDEMPOTENT_DUPLICATE");
  assert.equal(dupRes.existingRunId, retryRes.runId);

  // Cleanup test rows
  await sql`DELETE FROM research_experiment_assessments WHERE run_id = ${retryRes.runId}`;
  await sql`DELETE FROM research_monitoring_runs WHERE id = ${retryRes.runId}`;
  await sql.end();
});

test("fails closed with CONFIGURATION_ERROR when MONITORING_DATABASE_URL is missing even if DATABASE_URL is set", async () => {
  const prevMon = process.env.MONITORING_DATABASE_URL;
  const prevDb = process.env.DATABASE_URL;
  delete process.env.MONITORING_DATABASE_URL;
  process.env.DATABASE_URL = "postgresql://should_never_be_used:secret@127.0.0.1:5432/db";
  try {
    const res = await runExperimentMonitoring({ nowMs: NOW_MS, triggerSource: "no_mon_url_test" });
    assert.equal(res.persisted, false);
    assert.equal(res.persistenceStatus, "CONFIGURATION_ERROR");
    assert.equal(res.overallStatus, "CONFIGURATION_ERROR");
  } finally {
    if (prevMon !== undefined) process.env.MONITORING_DATABASE_URL = prevMon;
    if (prevDb !== undefined) process.env.DATABASE_URL = prevDb;
    else delete process.env.DATABASE_URL;
  }
});

test("CLI exits non-zero on DB connection/read failure without reporting HEALTHY", () => {
  const proc = spawnSync(process.execPath, ["scripts/run_experiment_monitoring.mjs"], {
    env: {
      ...process.env,
      MONITORING_DATABASE_URL: "postgresql://test:wrongpw@127.0.0.1:15532/signal_test",
      MONITOR_TRIGGER: "cli_fail_test"
    },
    encoding: "utf8"
  });
  assert.notEqual(proc.status, 0);
  const parsed = JSON.parse(proc.stdout.trim());
  assert.equal(parsed.persisted, false);
  assert.equal(parsed.persistenceStatus, "READ_FAILURE");
  assert.equal(parsed.overallStatus, "READ_FAILURE");
  assert.doesNotMatch(proc.stdout, /wrongpw/);
});
