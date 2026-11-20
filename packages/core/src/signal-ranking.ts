export type RankableSignal = {
  id: string;
  symbol: string;
  timeframe: string;
  strategyKey: string;
  eligible: boolean;
  riskValid: boolean;
  strategyApproved: boolean;
  qualityScore: number;
  costedRewardRisk: number;
  dataQualityState: string;
};

export type RankedSignalResult = RankableSignal & {
  rank: number | null;
  rejectedFromRanking: boolean;
  rejectionReason?: string;
};

/**
 * Ranks simultaneous research signals strictly within eligible, risk-valid candidates.
 * A high quality score can never override strategy approval or risk rejection.
 */
export function rankSignals(signals: RankableSignal[]): RankedSignalResult[] {
  const eligible: RankableSignal[] = [];
  const rejected: RankedSignalResult[] = [];

  for (const s of signals) {
    if (!s.eligible || !s.riskValid || ["STALE", "INVALID", "UNAVAILABLE"].includes(s.dataQualityState)) {
      rejected.push({
        ...s,
        rank: null,
        rejectedFromRanking: true,
        rejectionReason: !s.riskValid
          ? "Failed mandatory risk validation"
          : !s.eligible
            ? "Failed eligibility gate"
            : `Data quality ${s.dataQualityState}`
      });
    } else {
      eligible.push(s);
    }
  }

  eligible.sort((a, b) => {
    if (a.strategyApproved !== b.strategyApproved) return a.strategyApproved ? -1 : 1;
    if (b.qualityScore !== a.qualityScore) return b.qualityScore - a.qualityScore;
    return b.costedRewardRisk - a.costedRewardRisk;
  });

  const rankedEligible: RankedSignalResult[] = eligible.map((s, idx) => ({
    ...s,
    rank: idx + 1,
    rejectedFromRanking: false
  }));

  return [...rankedEligible, ...rejected];
}
