export type DependenceTradeInput = {
  signalKey: string;
  eventKey: string;
  symbol: string;
  entryTimestamp: number;
  netR: number;
};

export type DependenceAnalysisReport = {
  rawTradeCount: number;
  uniqueEventCount: number;
  uniqueClusterCount: number;
  avgClusterSize: number;
  intraClusterCorrelationProxy: number;
  effectiveSampleSize: number;
  sampleInflationRatio: number;
  rawMeanNetR: number;
  clusterMeanNetR: number;
  clusterStandardError: number;
  clusterCi95: [number, number];
  blockBootstrapCi95: [number, number];
  probabilityOfPositiveExpectancy: number;
  experimentsTested: number;
  bonferroniAlpha: number;
  statisticallySignificantAfterMultipleTesting: boolean;
  dependenceAssumptions: string[];
};

export function analyzeTradeDependence(input: {
  trades: DependenceTradeInput[];
  clusterWindowMs?: number;
  blockSize?: number;
  resamples?: number;
  experimentsTested?: number;
}): DependenceAnalysisReport {
  const windowMs = input.clusterWindowMs ?? 4 * 3_600_000;
  const blockSize = input.blockSize ?? 5;
  const resamples = input.resamples ?? 500;
  const experimentsTested = Math.max(1, input.experimentsTested ?? 1);

  const ordered = [...input.trades].sort((a, b) => a.entryTimestamp - b.entryTimestamp);
  const n = ordered.length;
  const uniqueEventCount = new Set(ordered.map((t) => t.eventKey)).size;

  if (n === 0) {
    return {
      rawTradeCount: 0,
      uniqueEventCount: 0,
      uniqueClusterCount: 0,
      avgClusterSize: 0,
      intraClusterCorrelationProxy: 0,
      effectiveSampleSize: 0,
      sampleInflationRatio: 1,
      rawMeanNetR: 0,
      clusterMeanNetR: 0,
      clusterStandardError: 0,
      clusterCi95: [0, 0],
      blockBootstrapCi95: [0, 0],
      probabilityOfPositiveExpectancy: 0,
      experimentsTested,
      bonferroniAlpha: Number((0.05 / experimentsTested).toFixed(6)),
      statisticallySignificantAfterMultipleTesting: false,
      dependenceAssumptions: []
    };
  }

  // Group simultaneous / correlated trades into chronological time clusters
  const clusters = new Map<number, DependenceTradeInput[]>();
  for (const t of ordered) {
    const bucket = Math.floor(t.entryTimestamp / windowMs);
    const arr = clusters.get(bucket);
    if (arr) arr.push(t);
    else clusters.set(bucket, [t]);
  }

  const clusterMeans: number[] = [];
  for (const arr of clusters.values()) {
    clusterMeans.push(arr.reduce((s, t) => s + t.netR, 0) / arr.length);
  }

  const k = clusterMeans.length;
  const avgClusterSize = n / Math.max(1, k);
  const rawMeanNetR = ordered.reduce((s, t) => s + t.netR, 0) / n;
  const clusterMeanNetR = clusterMeans.reduce((s, v) => s + v, 0) / Math.max(1, k);

  // Within-cluster vs total variance -> ICC proxy (clamped [0, 1])
  const totalVar = ordered.reduce((s, t) => s + (t.netR - rawMeanNetR) ** 2, 0) / Math.max(1, n - 1);
  const betweenVar = clusterMeans.reduce((s, m) => s + (m - clusterMeanNetR) ** 2, 0) / Math.max(1, k - 1);
  const icc = totalVar > 0 && avgClusterSize > 1 ? Math.max(0, Math.min(1, betweenVar / totalVar)) : 0;

  // Design effect DEFF = 1 + (m - 1) * icc => N_eff = N / DEFF
  const deff = 1 + Math.max(0, avgClusterSize - 1) * icc;
  const effectiveSampleSize = Math.max(1, Math.min(n, Math.round(n / deff)));

  const clusterSe = k > 1 ? Math.sqrt(betweenVar / k) : 0;
  const clusterCi95: [number, number] = [
    Number((clusterMeanNetR - 1.96 * clusterSe).toFixed(4)),
    Number((clusterMeanNetR + 1.96 * clusterSe).toFixed(4))
  ];

  // Deterministic chronological block bootstrap
  const netRs = ordered.map((t) => t.netR);
  let seed = 42;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  const numBlocks = Math.ceil(n / blockSize);
  const bootMeans: number[] = [];
  let positiveBoots = 0;
  for (let r = 0; r < resamples; r++) {
    let sum = 0;
    let count = 0;
    for (let b = 0; b < numBlocks; b++) {
      const start = Math.floor(rand() * Math.max(1, n - blockSize + 1));
      for (let j = 0; j < blockSize && count < n; j++) {
        sum += netRs[start + j]!;
        count++;
      }
    }
    const m = sum / count;
    bootMeans.push(m);
    if (m > 0) positiveBoots += 1;
  }
  bootMeans.sort((a, b) => a - b);
  const blockBootstrapCi95: [number, number] = [
    Number(bootMeans[Math.floor(0.025 * resamples)]!.toFixed(4)),
    Number(bootMeans[Math.floor(0.975 * resamples)]!.toFixed(4))
  ];

  const bonferroniAlpha = 0.05 / experimentsTested;
  const zStat = clusterSe > 0 ? clusterMeanNetR / clusterSe : 0;
  // Approximate two-sided critical z for Bonferroni alpha
  const criticalZ = experimentsTested <= 1 ? 1.96 : Math.sqrt(2 * Math.log(2 / bonferroniAlpha));
  const statisticallySignificantAfterMultipleTesting = clusterMeanNetR > 0 && zStat >= criticalZ;

  return {
    rawTradeCount: n,
    uniqueEventCount,
    uniqueClusterCount: k,
    avgClusterSize: Number(avgClusterSize.toFixed(2)),
    intraClusterCorrelationProxy: Number(icc.toFixed(4)),
    effectiveSampleSize,
    sampleInflationRatio: Number((n / effectiveSampleSize).toFixed(2)),
    rawMeanNetR: Number(rawMeanNetR.toFixed(4)),
    clusterMeanNetR: Number(clusterMeanNetR.toFixed(4)),
    clusterStandardError: Number(clusterSe.toFixed(4)),
    clusterCi95,
    blockBootstrapCi95,
    probabilityOfPositiveExpectancy: Number((positiveBoots / resamples).toFixed(4)),
    experimentsTested,
    bonferroniAlpha: Number(bonferroniAlpha.toFixed(6)),
    statisticallySignificantAfterMultipleTesting,
    dependenceAssumptions: [
      `Simultaneous trades grouped in ${windowMs / 3_600_000}h chronological clusters`,
      `Design-effect N_eff = N / (1 + (avgClusterSize - 1) * ICC)`,
      `Chronological block bootstrap (blockSize=${blockSize}, resamples=${resamples})`,
      `Bonferroni multiple-testing control across ${experimentsTested} experiments`
    ]
  };
}
