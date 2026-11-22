import { describe, expect, it } from "vitest";
import { evaluateResourcePreflight } from "./resource-policy.js";

describe("Multi-signal resource preflight policy", () => {
  const baseHealthy = {
    availMemMb: 3200,
    freeSwapMb: 12,
    psiSomeAvg10: 0,
    swapInPagesPerSec: 3,
    swapOutPagesPerSec: 6,
    containerOomCount: 0,
    loadPerCpu: 0.45,
    diskFreeGb: 27,
    criticalContainersHealthy: true,
    activeHeavyJobs: 0
  };

  it("allows execution with normal healthy resources", () => {
    const res = evaluateResourcePreflight({
      ...baseHealthy,
      freeSwapMb: 2048
    });
    expect(res.decision).toBe("EXECUTE");
    expect(res.safeToExecute).toBe(true);
    expect(res.reasons).toEqual([]);
    expect(res.warnings).toEqual([]);
  });

  it("allows execution with high available RAM, low free swap, and zero PSI", () => {
    const res = evaluateResourcePreflight(baseHealthy);
    expect(res.decision).toBe("EXECUTE");
    expect(res.safeToExecute).toBe(true);
    expect(res.warnings).toContain("low_free_swap_advisory_mb:12");
  });

  it("defers when available RAM is low (<512 MB) even with nearly full swap, or when PSI is elevated (>=10)", () => {
    const lowRam = evaluateResourcePreflight({ ...baseHealthy, availMemMb: 400, freeSwapMb: 8 });
    expect(lowRam.decision).toBe("DEFER");
    expect(lowRam.safeToExecute).toBe(false);
    expect(lowRam.reasons).toContain("low_avail_mem_mb:400");

    const highPsi = evaluateResourcePreflight({ ...baseHealthy, psiSomeAvg10: 15 });
    expect(highPsi.decision).toBe("DEFER");
    expect(highPsi.safeToExecute).toBe(false);

    const critPsi = evaluateResourcePreflight({ ...baseHealthy, psiSomeAvg10: 25 });
    expect(critPsi.decision).toBe("CRITICAL_ABORT");
    expect(critPsi.safeToExecute).toBe(false);
  });

  it("defers on active swap-in/swap-out thrashing, high CPU load, low disk, or heavy job concurrency", () => {
    expect(evaluateResourcePreflight({ ...baseHealthy, swapInPagesPerSec: 600 }).decision).toBe("DEFER");
    expect(evaluateResourcePreflight({ ...baseHealthy, swapOutPagesPerSec: 500 }).decision).toBe("DEFER");
    expect(evaluateResourcePreflight({ ...baseHealthy, loadPerCpu: 2.2 }).decision).toBe("DEFER");
    expect(evaluateResourcePreflight({ ...baseHealthy, loadPerCpu: 3.0 }).decision).toBe("CRITICAL_ABORT");
    expect(evaluateResourcePreflight({ ...baseHealthy, diskFreeGb: 1.5 }).decision).toBe("DEFER");
    expect(evaluateResourcePreflight({ ...baseHealthy, activeHeavyJobs: 1 }).decision).toBe("DEFER");
  });

  it("aborts critically on OOM events, unhealthy containers, low disk (<1GB), or critical RAM (<256MB)", () => {
    expect(evaluateResourcePreflight({ ...baseHealthy, containerOomCount: 1 }).decision).toBe("CRITICAL_ABORT");
    expect(evaluateResourcePreflight({ ...baseHealthy, criticalContainersHealthy: false }).decision).toBe("CRITICAL_ABORT");
    expect(evaluateResourcePreflight({ ...baseHealthy, diskFreeGb: 0.5 }).decision).toBe("CRITICAL_ABORT");
    expect(evaluateResourcePreflight({ ...baseHealthy, availMemMb: 180 }).decision).toBe("CRITICAL_ABORT");
  });

  it("fails closed on missing or invalid metrics", () => {
    expect(evaluateResourcePreflight({ ...baseHealthy, availMemMb: undefined }).decision).toBe("CRITICAL_ABORT");
    expect(evaluateResourcePreflight({ ...baseHealthy, availMemMb: -10 }).decision).toBe("CRITICAL_ABORT");
    expect(evaluateResourcePreflight({ ...baseHealthy, diskFreeGb: Number.NaN }).decision).toBe("CRITICAL_ABORT");
    expect(evaluateResourcePreflight({ ...baseHealthy, diskFreeGb: undefined }).decision).toBe("CRITICAL_ABORT");
    expect(evaluateResourcePreflight({ ...baseHealthy, loadPerCpu: null }).decision).toBe("CRITICAL_ABORT");
    expect(evaluateResourcePreflight({ ...baseHealthy, psiSomeAvg10: -1 }).decision).toBe("CRITICAL_ABORT");
    expect(evaluateResourcePreflight({ ...baseHealthy, swapInPagesPerSec: -5 }).decision).toBe("CRITICAL_ABORT");
    expect(evaluateResourcePreflight({ ...baseHealthy, swapOutPagesPerSec: Number.POSITIVE_INFINITY }).decision).toBe("CRITICAL_ABORT");
  });
});
