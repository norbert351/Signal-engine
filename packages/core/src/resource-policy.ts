export type ResourceSnapshot = {
  availMemMb: number | null | undefined;
  freeSwapMb?: number | null | undefined;
  psiSomeAvg10?: number | null | undefined;
  swapInPagesPerSec?: number | null | undefined;
  swapOutPagesPerSec?: number | null | undefined;
  containerOomCount?: number | null | undefined;
  loadPerCpu?: number | null | undefined;
  diskFreeGb?: number | null | undefined;
  criticalContainersHealthy?: boolean | null | undefined;
  activeHeavyJobs?: number | null | undefined;
  maxHeavyJobs?: number;
};

export type ResourcePreflightDecision = {
  decision: "EXECUTE" | "DEFER" | "CRITICAL_ABORT";
  safeToExecute: boolean;
  reasons: string[];
  warnings: string[];
};

function isValidNonNeg(val: unknown): val is number {
  return typeof val === "number" && Number.isFinite(val) && val >= 0;
}

export function evaluateResourcePreflight(snapshot: ResourceSnapshot): ResourcePreflightDecision {
  const reasons: string[] = [];
  const warnings: string[] = [];
  let critical = false;
  let defer = false;

  if (!isValidNonNeg(snapshot.availMemMb)) {
    return {
      decision: "CRITICAL_ABORT",
      safeToExecute: false,
      reasons: ["invalid_or_missing_avail_mem_mb"],
      warnings: []
    };
  }
  if (!isValidNonNeg(snapshot.diskFreeGb)) {
    return {
      decision: "CRITICAL_ABORT",
      safeToExecute: false,
      reasons: ["invalid_or_missing_disk_free_gb"],
      warnings: []
    };
  }
  if (!isValidNonNeg(snapshot.loadPerCpu)) {
    return {
      decision: "CRITICAL_ABORT",
      safeToExecute: false,
      reasons: ["invalid_or_missing_load_per_cpu"],
      warnings: []
    };
  }

  if (snapshot.criticalContainersHealthy === false) {
    critical = true;
    reasons.push("critical_containers_unhealthy");
  }
  if (isValidNonNeg(snapshot.containerOomCount) && snapshot.containerOomCount > 0) {
    critical = true;
    reasons.push(`container_oom_detected:${snapshot.containerOomCount}`);
  }
  if (snapshot.availMemMb < 256) {
    critical = true;
    reasons.push(`critical_low_avail_mem_mb:${snapshot.availMemMb}`);
  } else if (snapshot.availMemMb < 512) {
    defer = true;
    reasons.push(`low_avail_mem_mb:${snapshot.availMemMb}`);
  } else if (snapshot.availMemMb < 768) {
    warnings.push(`moderate_avail_mem_mb:${snapshot.availMemMb}`);
  }

  if (snapshot.diskFreeGb < 1.0) {
    critical = true;
    reasons.push(`critical_low_disk_gb:${snapshot.diskFreeGb}`);
  } else if (snapshot.diskFreeGb < 2.0) {
    defer = true;
    reasons.push(`low_disk_gb:${snapshot.diskFreeGb}`);
  }

  if (snapshot.loadPerCpu >= 3.0) {
    critical = true;
    reasons.push(`critical_cpu_load_per_cpu:${snapshot.loadPerCpu}`);
  } else if (snapshot.loadPerCpu >= 2.0) {
    defer = true;
    reasons.push(`high_cpu_load_per_cpu:${snapshot.loadPerCpu}`);
  }

  if (snapshot.psiSomeAvg10 !== undefined && snapshot.psiSomeAvg10 !== null) {
    if (!isValidNonNeg(snapshot.psiSomeAvg10)) {
      return {
        decision: "CRITICAL_ABORT",
        safeToExecute: false,
        reasons: ["invalid_psi_some_avg10"],
        warnings: []
      };
    }
    if (snapshot.psiSomeAvg10 >= 25) {
      critical = true;
      reasons.push(`critical_memory_psi:${snapshot.psiSomeAvg10}`);
    } else if (snapshot.psiSomeAvg10 >= 10) {
      defer = true;
      reasons.push(`elevated_memory_psi:${snapshot.psiSomeAvg10}`);
    } else if (snapshot.psiSomeAvg10 >= 2) {
      warnings.push(`moderate_memory_psi:${snapshot.psiSomeAvg10}`);
    }
  }

  const si = snapshot.swapInPagesPerSec ?? 0;
  const so = snapshot.swapOutPagesPerSec ?? 0;
  if (!isValidNonNeg(si) || !isValidNonNeg(so)) {
    return {
      decision: "CRITICAL_ABORT",
      safeToExecute: false,
      reasons: ["invalid_swap_io_rate"],
      warnings: []
    };
  }
  if (si >= 500 || so >= 500) {
    defer = true;
    reasons.push(`active_swap_thrashing:si=${si},so=${so}`);
  }

  const maxHeavy = snapshot.maxHeavyJobs ?? 1;
  const activeHeavy = snapshot.activeHeavyJobs ?? 0;
  if (isValidNonNeg(activeHeavy) && activeHeavy >= maxHeavy) {
    defer = true;
    reasons.push(`heavy_job_concurrency_limit:${activeHeavy}/${maxHeavy}`);
  }

  if (isValidNonNeg(snapshot.freeSwapMb) && snapshot.freeSwapMb < 128) {
    warnings.push(`low_free_swap_advisory_mb:${snapshot.freeSwapMb}`);
  }

  if (critical) {
    return { decision: "CRITICAL_ABORT", safeToExecute: false, reasons, warnings };
  }
  if (defer) {
    return { decision: "DEFER", safeToExecute: false, reasons, warnings };
  }
  return { decision: "EXECUTE", safeToExecute: true, reasons, warnings };
}
