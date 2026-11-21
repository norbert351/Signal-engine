import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { runRollingWalkForward } from "./rolling-walk-forward.js";
import { analyzeTradeDependence } from "./dependence-analysis.js";

describe("Python/TypeScript validation parity fixtures", () => {
  it("matches expectedWalkForward and expectedDependence exactly", () => {
    const fixturePath = path.resolve(process.cwd(), "../../tests/parity/validation-fixtures.json");
    const fixture = JSON.parse(fs.readFileSync(fixturePath, "utf-8"));

    const wf = runRollingWalkForward(fixture.trades, fixture.config);
    expect(wf).toEqual(fixture.expectedWalkForward);

    const dep = analyzeTradeDependence({
      trades: fixture.trades.map((t: any) => ({
        signalKey: t.signalKey,
        eventKey: t.eventKey,
        symbol: t.symbol,
        entryTimestamp: t.entryTimestamp,
        netR: t.netR,
      })),
      experimentsTested: 3,
    });
    expect(dep.rawTradeCount).toBe(fixture.expectedDependence.rawTradeCount);
    expect(dep.uniqueEventCount).toBe(fixture.expectedDependence.uniqueEventCount);
    expect(dep.uniqueClusterCount).toBe(fixture.expectedDependence.uniqueClusterCount);
    expect(dep.effectiveSampleSize).toBe(fixture.expectedDependence.effectiveSampleSize);
    expect(dep.clusterMeanNetR).toBe(fixture.expectedDependence.clusterMeanNetR);
    expect(dep.clusterCi95).toEqual(fixture.expectedDependence.clusterCi95);
    expect(dep.bonferroniAlpha).toBe(fixture.expectedDependence.bonferroniAlpha);
  });
});
