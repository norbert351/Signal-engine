import { describe, expect, it } from "vitest";
import { ema, pricePrecisionFor, rewardRisk, validateCandidate, validateSignalLevels } from "./index.js";
import { assessSignalRisk } from "./risk.js";
describe("technical analysis core", () => {
 it("builds an EMA series", () => expect(ema([1,2,3],2)).toHaveLength(2));
 it("calculates directional R multiple", () => expect(rewardRisk("LONG",100,95,110)).toBe(2));
 it("rejects a weak target", () => expect(() => validateCandidate({direction:"LONG",entry:100,stopLoss:95,targets:[108],timeframe:"5m",rationale:["rule"]},2)).toThrow());
 it("handles floating-point R:R boundary and XAG_USD precision", () => {
  expect(pricePrecisionFor("XAG_USD")).toBe(2);
  const res = validateSignalLevels("LONG", 100.1, 99.1, [100.1 + (100.1 - 99.1) * 2 - 1e-12], 2);
  expect(res.valid).toBe(true);
 });
 it("calibrates risk holding period and funding by timeframe and market", () => {
  const fx = assessSignalRisk({
   direction: "LONG",
   entry: 1.1,
   stopLoss: 1.093,
   targets: [1.114],
   timeframe: "15m",
   market: "forex",
   policy: { minimumRewardRisk: 2, maximumStopDistancePct: 5, maxTargets: 2 }
  });
  const crypto = assessSignalRisk({
   direction: "LONG",
   entry: 100,
   stopLoss: 98,
   targets: [104],
   timeframe: "15m",
   market: "crypto_perpetual",
   policy: { minimumRewardRisk: 2, maximumStopDistancePct: 5, maxTargets: 2 }
  });
  expect(fx.valid).toBe(true);
  expect(crypto.valid).toBe(true);
  expect(fx.estimatedRoundTripCostPct).toBeLessThan(crypto.estimatedRoundTripCostPct);
 });
});
