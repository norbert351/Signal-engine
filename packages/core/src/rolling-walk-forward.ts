import { simulateChronologicalPortfolio, type PortfolioTradeRecord } from "./portfolio-accounting.js";

export type WalkForwardMode = "ROLLING" | "EXPANDING";

export type WalkForwardConfig = {
  mode: WalkForwardMode;
  trainDays: number;
  valDays: number;
  testDays: number;
  stepDays: number;
  embargoHours: number;
  riskPerTradePct?: number;
};

export type WalkForwardTrade = PortfolioTradeRecord & {
  eventKey: string;
};

export type WalkForwardFoldResult = {
  foldIndex: number;
  trainStartIso: string;
  trainEndIso: string;
  valEndIso: string;
  testEndIso: string;
  trainTrades: number;
  valTrades: number;
  testTrades: number;
  purgedCount: number;
  trainPf: number;
  valPf: number;
  testPf: number;
  testAvgNetR: number;
  testMaxDrawdownPct: number;
  testUniqueSymbols: number;
  positiveFold: boolean;
  foldPass: boolean;
};

export type RollingWalkForwardReport = {
  config: WalkForwardConfig;
  totalFolds: number;
  evaluatedFolds: number;
  positiveFolds: number;
  positiveFoldPct: number;
  medianTestPf: number;
  worstTestPf: number;
  meanTestAvgNetR: number;
  testExpectancyDispersion: number;
  oosDegradationFromTrain: number;
  folds: WalkForwardFoldResult[];
};

const DAY_MS = 86_400_000;

function median(vals: number[]): number {
  if (!vals.length) return 0;
  const s = [...vals].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 === 1 ? s[mid]! : (s[mid - 1]! + s[mid]!) / 2;
}

export function runRollingWalkForward(
  trades: WalkForwardTrade[],
  config: WalkForwardConfig
): RollingWalkForwardReport {
  const ordered = [...trades]
    .filter((t) => t.resolved && !t.ambiguous)
    .sort((a, b) => a.entryTimestamp - b.entryTimestamp);

  if (ordered.length === 0) {
    return {
      config,
      totalFolds: 0,
      evaluatedFolds: 0,
      positiveFolds: 0,
      positiveFoldPct: 0,
      medianTestPf: 0,
      worstTestPf: 0,
      meanTestAvgNetR: 0,
      testExpectancyDispersion: 0,
      oosDegradationFromTrain: 0,
      folds: []
    };
  }

  const firstTs = ordered[0]!.entryTimestamp;
  const lastTs = ordered[ordered.length - 1]!.entryTimestamp;
  const trainMs = config.trainDays * DAY_MS;
  const valMs = config.valDays * DAY_MS;
  const testMs = config.testDays * DAY_MS;
  const stepMs = config.stepDays * DAY_MS;
  const embargoMs = config.embargoHours * 3_600_000;
  const riskPct = config.riskPerTradePct ?? 1;

  const folds: WalkForwardFoldResult[] = [];
  let cursor = firstTs;
  let foldIndex = 0;

  while (cursor + trainMs + valMs + testMs <= lastTs + DAY_MS) {
    const trainStart = config.mode === "EXPANDING" ? firstTs : cursor;
    const trainEnd = cursor + trainMs;
    const valStart = trainEnd + embargoMs;
    const valEnd = trainEnd + valMs;
    const testStart = valEnd + embargoMs;
    const testEnd = valEnd + testMs;

    let purgedCount = 0;
    const trainSet: WalkForwardTrade[] = [];
    const seenEvents = new Set<string>();
    for (const t of ordered) {
      if (t.entryTimestamp >= trainStart && t.entryTimestamp < trainEnd) {
        if (t.exitTimestamp > valStart) {
          purgedCount += 1;
          continue;
        }
        trainSet.push(t);
        seenEvents.add(t.eventKey);
      }
    }

    const valSet: WalkForwardTrade[] = [];
    for (const t of ordered) {
      if (t.entryTimestamp >= valStart && t.entryTimestamp < valEnd) {
        if (seenEvents.has(t.eventKey) || t.exitTimestamp > testStart) {
          purgedCount += 1;
          continue;
        }
        valSet.push(t);
        seenEvents.add(t.eventKey);
      }
    }

    const testSet: WalkForwardTrade[] = [];
    for (const t of ordered) {
      if (t.entryTimestamp >= testStart && t.entryTimestamp < testEnd) {
        if (seenEvents.has(t.eventKey)) {
          purgedCount += 1;
          continue;
        }
        testSet.push(t);
      }
    }

    const evalPort = (arr: WalkForwardTrade[]) =>
      simulateChronologicalPortfolio(arr, {
        initialCapital: 10000,
        riskPerTradePct: riskPct,
        maxConcurrentPositions: null,
        onePerSymbol: false
      });

    const trP = evalPort(trainSet);
    const vaP = evalPort(valSet);
    const teP = evalPort(testSet);
    const testUniqueSymbols = new Set(testSet.map((t) => t.symbol)).size;
    const positiveFold = testSet.length > 0 && teP.individualTradeR.avgNetR > 0;
    const foldPass = testSet.length >= 10 && teP.individualTradeR.profitFactor >= 1.0;

    folds.push({
      foldIndex,
      trainStartIso: new Date(trainStart).toISOString(),
      trainEndIso: new Date(trainEnd).toISOString(),
      valEndIso: new Date(valEnd).toISOString(),
      testEndIso: new Date(testEnd).toISOString(),
      trainTrades: trainSet.length,
      valTrades: valSet.length,
      testTrades: testSet.length,
      purgedCount,
      trainPf: trP.individualTradeR.profitFactor,
      valPf: vaP.individualTradeR.profitFactor,
      testPf: teP.individualTradeR.profitFactor,
      testAvgNetR: teP.individualTradeR.avgNetR,
      testMaxDrawdownPct: teP.drawdown.maxDrawdownPct,
      testUniqueSymbols,
      positiveFold,
      foldPass
    });

    cursor += stepMs;
    foldIndex += 1;
  }

  const activeFolds = folds.filter((f) => f.testTrades > 0);
  const testPfs = activeFolds.map((f) => f.testPf);
  const testRs = activeFolds.map((f) => f.testAvgNetR);
  const trainPfs = activeFolds.map((f) => f.trainPf);
  const positiveFolds = activeFolds.filter((f) => f.positiveFold).length;
  const meanTestAvgNetR = testRs.length ? testRs.reduce((s, v) => s + v, 0) / testRs.length : 0;
  const stdTestR = testRs.length
    ? Math.sqrt(testRs.reduce((s, v) => s + (v - meanTestAvgNetR) ** 2, 0) / testRs.length)
    : 0;
  const meanTrainPf = trainPfs.length ? trainPfs.reduce((s, v) => s + v, 0) / trainPfs.length : 0;
  const medTestPf = median(testPfs);

  return {
    config,
    totalFolds: folds.length,
    evaluatedFolds: activeFolds.length,
    positiveFolds,
    positiveFoldPct: activeFolds.length ? Number(((positiveFolds / activeFolds.length) * 100).toFixed(2)) : 0,
    medianTestPf: Number(medTestPf.toFixed(4)),
    worstTestPf: testPfs.length ? Number(Math.min(...testPfs).toFixed(4)) : 0,
    meanTestAvgNetR: Number(meanTestAvgNetR.toFixed(4)),
    testExpectancyDispersion: Number(stdTestR.toFixed(4)),
    oosDegradationFromTrain: Number((meanTrainPf - medTestPf).toFixed(4)),
    folds
  };
}
