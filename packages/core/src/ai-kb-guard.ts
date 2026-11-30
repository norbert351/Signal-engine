export type KnowledgeCitationRef = {
  sourceDocument: string;
  pageOrChunkRef: string;
  concept: string;
  relationshipToSignal: string;
  knownDisagreement: string | null;
  implementationStatus: "IMPLEMENTED" | "ADVISORY_ONLY";
};

export type DeterministicSignalSnapshot = {
  entryPrice: number;
  stopLoss: number;
  takeProfit: number;
  setupQualityScore: number;
  calibratedProbability: number | null;
  rejectionReasons: string[];
  qualificationStatus: string;
};

export type AiExplanationEnvelope = {
  provider: "deepseek" | "deterministic_fallback";
  model: string;
  promptVersion: string;
  snapshotHash: string;
  citations: KnowledgeCitationRef[];
  narrativeSummary: string;
  proposedOverrides?: Partial<DeterministicSignalSnapshot>;
};

/**
 * Enforces that AI commentary can NEVER alter deterministic entry, SL, TP,
 * quality score, calibrated probability, rejection reasons, or qualification status.
 */
export function enforceAiReadOnlyGuard(input: {
  deterministic: DeterministicSignalSnapshot;
  aiEnvelope: AiExplanationEnvelope;
}): {
  safe: true;
  deterministic: DeterministicSignalSnapshot;
  aiAttemptedOverride: boolean;
  overrideFields: string[];
  citations: KnowledgeCitationRef[];
  narrativeSummary: string;
} {
  if (input.aiEnvelope.citations.length === 0) {
    throw new Error("AI explanation must include at least one traceable source citation");
  }
  for (const c of input.aiEnvelope.citations) {
    if (!c.sourceDocument || !c.pageOrChunkRef) {
      throw new Error("Citation missing sourceDocument or pageOrChunkRef");
    }
  }

  const overrides: string[] = [];
  const p = input.aiEnvelope.proposedOverrides;
  if (p) {
    if (p.entryPrice !== undefined && p.entryPrice !== input.deterministic.entryPrice) overrides.push("entryPrice");
    if (p.stopLoss !== undefined && p.stopLoss !== input.deterministic.stopLoss) overrides.push("stopLoss");
    if (p.takeProfit !== undefined && p.takeProfit !== input.deterministic.takeProfit) overrides.push("takeProfit");
    if (p.setupQualityScore !== undefined && p.setupQualityScore !== input.deterministic.setupQualityScore) {
      overrides.push("setupQualityScore");
    }
    if (
      p.calibratedProbability !== undefined &&
      p.calibratedProbability !== input.deterministic.calibratedProbability
    ) {
      overrides.push("calibratedProbability");
    }
    if (p.qualificationStatus !== undefined && p.qualificationStatus !== input.deterministic.qualificationStatus) {
      overrides.push("qualificationStatus");
    }
    if (
      p.rejectionReasons !== undefined &&
      JSON.stringify(p.rejectionReasons) !== JSON.stringify(input.deterministic.rejectionReasons)
    ) {
      overrides.push("rejectionReasons");
    }
  }

  return {
    safe: true,
    deterministic: input.deterministic,
    aiAttemptedOverride: overrides.length > 0,
    overrideFields: overrides,
    citations: input.aiEnvelope.citations,
    narrativeSummary:
      overrides.length > 0
        ? "AI override attempt stripped; deterministic signal parameters preserved."
        : input.aiEnvelope.narrativeSummary
  };
}
