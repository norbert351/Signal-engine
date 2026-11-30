import { describe, expect, it, vi } from "vitest";
import { EXP10_FORWARD_EXPERIMENT_ID, EXP10_FROZEN_CONFIG_HASH } from "@signal-engine/core";
import { evaluateExp10AlertConditions } from "./monitoring.js";

describe("EXP-10 Operational Monitoring & Cycle Runner Safety", () => {
  it("emits zero alerts when EXP-10 is not registered", () => {
    expect(evaluateExp10AlertConditions({ nowMs: Date.now(), experiment: null })).toEqual([]);
  });

  it("detects hash mismatch, missed daily evaluation (>26h), drawdown (>15%), and stale symbols (>=4)", () => {
    const nowMs = Date.UTC(2026, 10, 30, 3, 0, 0);
    const alerts = evaluateExp10AlertConditions({
      nowMs,
      experiment: {
        state: "RUNNING",
        configurationHash: "badhash000000000",
        lastEvaluationAt: new Date(nowMs - 30 * 3_600_000)
      },
      latestSnapshot: {
        drawdown20bpsPct: "16.5",
        missingSymbols: ["A", "B", "C", "D"]
      }
    });
    expect(alerts.map((a) => a.dedupeKey)).toEqual([
      "exp10:hash_mismatch",
      "exp10:missed_daily_eval",
      "exp10:excessive_drawdown",
      "exp10:stale_daily_candles"
    ]);
  });

  it("enforces fail-closed EXP10_ENABLED and DB state guards in runExp10Cycle", async () => {
    const mod = await import("../../../scripts/run_exp10_forward_shadow_cycle.mjs");
    const r1 = await mod.runExp10Cycle({ enabledEnv: "false" });
    expect(r1).toEqual({ skipped: true, reason: "EXP10_ENABLED_NOT_TRUE" });

    const r2 = await mod.runExp10Cycle({
      enabledEnv: "true",
      getForwardExperimentDb: vi.fn(async () => null)
    });
    expect(r2).toEqual({ skipped: true, reason: "EXP10_NOT_REGISTERED" });

    const r3 = await mod.runExp10Cycle({
      enabledEnv: "true",
      getForwardExperimentDb: vi.fn(async () => ({
        experimentId: EXP10_FORWARD_EXPERIMENT_ID,
        configurationHash: EXP10_FROZEN_CONFIG_HASH,
        state: "PAUSED"
      }))
    });
    expect(r3).toEqual({ skipped: true, reason: "EXP10_STATE_PAUSED" });

    const auditLog = vi.fn(async () => ({}));
    await expect(
      mod.runExp10Cycle({
        enabledEnv: "true",
        getForwardExperimentDb: vi.fn(async () => ({
          experimentId: EXP10_FORWARD_EXPERIMENT_ID,
          configurationHash: "wronghash0000000",
          state: "RUNNING"
        })),
        appendForwardAuditLogDb: auditLog
      })
    ).rejects.toThrow(/hash mismatch/i);
    expect(auditLog).toHaveBeenCalledWith(expect.objectContaining({ eventType: "CONFIG_HASH_MISMATCH" }));
  });
});
