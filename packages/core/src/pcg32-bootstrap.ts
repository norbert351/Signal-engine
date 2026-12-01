const MASK64 = 0xffffffffffffffffn;
const MASK32 = 0xffffffffn;
const PCG_MULT = 6364136223846793005n;

/**
 * Deterministic 32-bit PCG-XSH-RR PRNG (exact parity with Python implementation).
 * Uses explicit 64-bit unsigned BigInt state and 32-bit unsigned output rotation.
 */
export class Pcg32 {
  private state: bigint;
  private readonly inc: bigint;

  constructor(seed: number | bigint = 42, seq: number | bigint = 1) {
    this.state = 0n;
    this.inc = ((BigInt(seq) << 1n) | 1n) & MASK64;
    this.nextUint32();
    this.state = (this.state + (BigInt(seed) & MASK64)) & MASK64;
    this.nextUint32();
  }

  nextUint32(): number {
    const oldstate = this.state;
    this.state = (oldstate * PCG_MULT + this.inc) & MASK64;
    const xorshifted = Number((((oldstate >> 18n) ^ oldstate) >> 27n) & MASK32) >>> 0;
    const rot = Number(oldstate >> 59n);
    return ((xorshifted >>> rot) | (xorshifted << ((-rot) & 31))) >>> 0;
  }

  nextFloat(): number {
    return this.nextUint32() / 4294967296;
  }

  nextBounded(bound: number): number {
    if (!Number.isInteger(bound) || bound <= 0) {
      throw new Error(`PCG32 bound must be a positive integer, got ${bound}`);
    }
    const b = bound >>> 0;
    const threshold = (-b >>> 0) % b;
    while (true) {
      const r = this.nextUint32();
      if (r >= threshold) return r % b;
    }
  }
}

/**
 * Canonical linear-interpolated percentile (Hyndman-Fan Type 7 / NumPy linear).
 */
export function canonicalPercentile(sortedValues: readonly number[], q: number): number | null {
  const n = sortedValues.length;
  if (n === 0 || q < 0 || q > 1 || !Number.isFinite(q)) return null;
  if (n === 1) return sortedValues[0]!;
  const idx = (n - 1) * q;
  const lo = Math.floor(idx);
  const hi = Math.ceil(idx);
  const frac = idx - lo;
  return sortedValues[lo]! * (1 - frac) + sortedValues[hi]! * frac;
}

export type CanonicalBootstrapResult = {
  prngAlgorithm: "PCG32-XSH-RR";
  prngVersion: "pcg32-v1";
  bootstrapSpecVersion: "boot-v1";
  seed: number;
  seq: number;
  iterations: number;
  clusterCount: number;
  confidenceLevel: number;
  mean: number | null;
  standardError: number | null;
  lowerBound: number | null;
  upperBound: number | null;
  sampledIndicesPreview: number[];
};

export function runCanonicalClusterBootstrap(input: {
  clusters: ReadonlyArray<readonly number[]>;
  seed?: number;
  seq?: number;
  iterations?: number;
  confidenceLevel?: number;
}): CanonicalBootstrapResult {
  const seed = input.seed ?? 42;
  const seq = input.seq ?? 1;
  const iterations = input.iterations ?? 1000;
  const confidenceLevel = input.confidenceLevel ?? 0.95;

  const nonEmpty = input.clusters.filter((g) => g.length > 0 && g.every(Number.isFinite));
  const cCount = nonEmpty.length;
  if (cCount === 0 || iterations <= 0) {
    return {
      prngAlgorithm: "PCG32-XSH-RR",
      prngVersion: "pcg32-v1",
      bootstrapSpecVersion: "boot-v1",
      seed,
      seq,
      iterations,
      clusterCount: cCount,
      confidenceLevel,
      mean: null,
      standardError: null,
      lowerBound: null,
      upperBound: null,
      sampledIndicesPreview: []
    };
  }

  const rng = new Pcg32(seed, seq);
  const sampledIndicesPreview: number[] = [];
  const bootMeans: number[] = [];

  for (let b = 0; b < iterations; b++) {
    let sum = 0;
    let cnt = 0;
    for (let k = 0; k < cCount; k++) {
      const idx = rng.nextBounded(cCount);
      if (sampledIndicesPreview.length < 16) sampledIndicesPreview.push(idx);
      const grp = nonEmpty[idx]!;
      for (const v of grp) {
        sum += v;
        cnt += 1;
      }
    }
    bootMeans.push(cnt > 0 ? sum / cnt : 0);
  }

  bootMeans.sort((a, b) => a - b);
  const bootAvg = bootMeans.reduce((a, b) => a + b, 0) / bootMeans.length;
  const se =
    bootMeans.length > 1
      ? Math.sqrt(bootMeans.reduce((s, m) => s + (m - bootAvg) ** 2, 0) / (bootMeans.length - 1))
      : 0;
  const alpha = (1 - confidenceLevel) / 2;
  const lo = canonicalPercentile(bootMeans, alpha) ?? bootMeans[0]!;
  const hi = canonicalPercentile(bootMeans, 1 - alpha) ?? bootMeans[bootMeans.length - 1]!;

  return {
    prngAlgorithm: "PCG32-XSH-RR",
    prngVersion: "pcg32-v1",
    bootstrapSpecVersion: "boot-v1",
    seed,
    seq,
    iterations,
    clusterCount: cCount,
    confidenceLevel,
    mean: Number(bootAvg.toFixed(6)),
    standardError: Number(se.toFixed(6)),
    lowerBound: Number(lo.toFixed(6)),
    upperBound: Number(hi.toFixed(6)),
    sampledIndicesPreview
  };
}
