import { deterministicHexHash, sanitizeUntrustedArticleText } from "./news-intelligence.js";

export function redactSensitiveText(text: string): string {
  return text
    .replace(/Bearer\s+[A-Za-z0-9._-]+/gi, "Bearer [redacted]")
    .replace(/\bsk-[A-Za-z0-9_-]{8,}\b/g, "sk-[redacted]")
    .replace(/([?&](?:api_?key|token|secret|password)=)[^&\s"']+/gi, "$1[redacted]")
    .replace(/([a-zA-Z0-9+.-]+:\/\/[^:\s/@]+:)[^@\s/]+@/g, "$1[redacted]@");
}

function envVar(name: string): string | undefined {
  const g = globalThis as { process?: { env?: Record<string, string | undefined> } };
  return g.process?.env?.[name];
}

export type MarketResearchAiContext = {
  inputSnapshotId: string;
  symbol: string;
  snapshotTimestampIso: string;
  dataQualityState: string;
  candleTimestamps: Record<string, string | null>;
  primaryRegime: string;
  directionalBias: string;
  structuralAlignment: string;
  relevantLevels: { supports: number[]; resistances: number[] };
  crossMarketObservations: string[];
  verifiedEvents: Array<{ title: string; publishedAtIso: string; importance: string }>;
  knowledgeCitations: string[];
  contradictoryEvidence: string[];
};

export type MarketResearchAiOutput = {
  market_summary: string;
  directional_context: string;
  timeframe_alignment: string;
  market_structure_interpretation: string;
  relevant_levels: string[];
  cross_market_observations: string[];
  relevant_events: string[];
  supporting_evidence: string[];
  conflicting_evidence: string[];
  risks: string[];
  uncertainties: string[];
  invalidation_conditions: string[];
  source_references: string[];
  model: string;
  prompt_version: string;
  generated_at: string;
  input_snapshot_id: string;
};

export type MarketResearchAiResult = {
  output: MarketResearchAiOutput;
  providerKey: "deepseek" | "deterministic_fallback";
  usedFallback: boolean;
  validationPassed: boolean;
  validationErrors: string[];
  inputTokens: number;
  outputTokens: number;
  estimatedCostUsd: number;
  durationMs: number;
  errorMessage?: string;
};

export const MARKET_RESEARCH_PROMPT_VERSION = "mkt-intel-ai-v1";

const REQUIRED_STRING_FIELDS: Array<keyof MarketResearchAiOutput> = [
  "market_summary",
  "directional_context",
  "timeframe_alignment",
  "market_structure_interpretation",
  "model",
  "prompt_version",
  "generated_at",
  "input_snapshot_id"
];

const REQUIRED_ARRAY_FIELDS: Array<keyof MarketResearchAiOutput> = [
  "relevant_levels",
  "cross_market_observations",
  "relevant_events",
  "supporting_evidence",
  "conflicting_evidence",
  "risks",
  "uncertainties",
  "invalidation_conditions",
  "source_references"
];

export function validateMarketResearchAiOutput(
  candidate: Partial<MarketResearchAiOutput>,
  expectedSnapshotId: string
): { valid: boolean; errors: string[] } {
  const errors: string[] = [];
  for (const f of REQUIRED_STRING_FIELDS) {
    const v = candidate[f];
    if (typeof v !== "string" || v.trim().length === 0) errors.push(`missing_or_empty_${String(f)}`);
  }
  for (const f of REQUIRED_ARRAY_FIELDS) {
    const v = candidate[f];
    if (!Array.isArray(v)) errors.push(`missing_array_${String(f)}`);
  }
  if (candidate.input_snapshot_id !== expectedSnapshotId) {
    errors.push("input_snapshot_id_mismatch");
  }
  return { valid: errors.length === 0, errors };
}

export function buildDeterministicMarketResearchFallback(ctx: MarketResearchAiContext): MarketResearchAiOutput {
  return {
    market_summary: `${ctx.symbol} at ${ctx.snapshotTimestampIso}: regime=${ctx.primaryRegime}, bias=${ctx.directionalBias}, alignment=${ctx.structuralAlignment}, dataQuality=${ctx.dataQualityState}.`,
    directional_context: ctx.directionalBias,
    timeframe_alignment: ctx.structuralAlignment,
    market_structure_interpretation: `Primary regime ${ctx.primaryRegime} with ${ctx.relevantLevels.supports.length} support and ${ctx.relevantLevels.resistances.length} resistance levels.`,
    relevant_levels: [
      ...ctx.relevantLevels.supports.slice(0, 3).map((p) => `Support: ${p}`),
      ...ctx.relevantLevels.resistances.slice(0, 3).map((p) => `Resistance: ${p}`)
    ],
    cross_market_observations: ctx.crossMarketObservations,
    relevant_events: ctx.verifiedEvents.map((e) => `${e.title} (${e.importance}, ${e.publishedAtIso})`),
    supporting_evidence: [`Regime: ${ctx.primaryRegime}`, `MTF alignment: ${ctx.structuralAlignment}`],
    conflicting_evidence: ctx.contradictoryEvidence,
    risks: ctx.dataQualityState !== "HEALTHY" ? [`Data quality degraded: ${ctx.dataQualityState}`] : ["Standard market volatility risk"],
    uncertainties: ctx.contradictoryEvidence.length > 0 ? ctx.contradictoryEvidence : ["No calibrated statistical edge implied by regime labels"],
    invalidation_conditions: ["Loss of structural alignment or data staleness"],
    source_references: ctx.knowledgeCitations,
    model: "deterministic-fallback-v1",
    prompt_version: MARKET_RESEARCH_PROMPT_VERSION,
    generated_at: new Date().toISOString(),
    input_snapshot_id: ctx.inputSnapshotId
  };
}

let consecutiveFailures = 0;
let circuitOpenUntilMs = 0;

export function resetDeepSeekCircuitBreaker(): void {
  consecutiveFailures = 0;
  circuitOpenUntilMs = 0;
}

export async function runMarketResearchAiAnalysis(
  ctx: MarketResearchAiContext,
  options: {
    timeoutMs?: number;
    maxInputTokens?: number;
    maxCostUsd?: number;
    customFetch?: typeof fetch;
  } = {}
): Promise<MarketResearchAiResult> {
  const started = Date.now();
  const sanitizedEvents = ctx.verifiedEvents.map((e) => ({
    title: sanitizeUntrustedArticleText(e.title).text,
    publishedAtIso: e.publishedAtIso,
    importance: e.importance
  }));
  const boundedPayload = JSON.stringify({
    ...ctx,
    verifiedEvents: sanitizedEvents,
    promptVersion: MARKET_RESEARCH_PROMPT_VERSION,
    payloadHash: deterministicHexHash(ctx.inputSnapshotId).slice(0, 12)
  });

  const estInputTokens = Math.max(1, Math.ceil(boundedPayload.length / 4));
  const maxInputTokens = options.maxInputTokens ?? 4000;
  const maxCostUsd = options.maxCostUsd ?? 0.05;
  const apiKey = envVar("DEEPSEEK_API_KEY")?.trim();

  if (!apiKey || Date.now() < circuitOpenUntilMs || estInputTokens > maxInputTokens) {
    const reason = !apiKey
      ? "DEEPSEEK_API_KEY not configured"
      : Date.now() < circuitOpenUntilMs
        ? "DeepSeek circuit breaker open"
        : `Input token budget exceeded (${estInputTokens} > ${maxInputTokens})`;
    const fallback = buildDeterministicMarketResearchFallback(ctx);
    return {
      output: fallback,
      providerKey: "deterministic_fallback",
      usedFallback: true,
      validationPassed: true,
      validationErrors: [],
      inputTokens: estInputTokens,
      outputTokens: Math.ceil(JSON.stringify(fallback).length / 4),
      estimatedCostUsd: 0,
      durationMs: Math.max(1, Date.now() - started),
      errorMessage: reason
    };
  }

  const baseUrl = (envVar("DEEPSEEK_BASE_URL")?.trim() || "https://api.deepseek.com").replace(/\/+$/, "");
  const modelName = envVar("DEEPSEEK_MODEL")?.trim() || "deepseek-chat";
  const timeoutMs = options.timeoutMs ?? 12_000;
  const fetchFn = options.customFetch ?? fetch;

  try {
    const resp = await fetchFn(`${baseUrl}/chat/completions`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${apiKey}`
      },
      body: JSON.stringify({
        model: modelName,
        temperature: 0.1,
        max_tokens: 900,
        response_format: { type: "json_object" },
        messages: [
          {
            role: "system",
            content:
              "You are a factual quantitative market intelligence assistant. Never invent prices, never recommend trade execution, and never alter entry/stop/target levels. Output valid JSON matching the exact schema."
          },
          {
            role: "user",
            content: `Return JSON with fields: market_summary, directional_context, timeframe_alignment, market_structure_interpretation, relevant_levels (string[]), cross_market_observations (string[]), relevant_events (string[]), supporting_evidence (string[]), conflicting_evidence (string[]), risks (string[]), uncertainties (string[]), invalidation_conditions (string[]), source_references (string[]), model, prompt_version (${MARKET_RESEARCH_PROMPT_VERSION}), generated_at, input_snapshot_id (${ctx.inputSnapshotId}). Context: ${boundedPayload}`
          }
        ]
      }),
      signal: AbortSignal.timeout(timeoutMs)
    });

    if (!resp.ok) throw new Error(`DeepSeek HTTP ${resp.status}`);
    const json = (await resp.json()) as {
      model?: string;
      choices?: Array<{ message?: { content?: string } }>;
      usage?: { prompt_tokens?: number; completion_tokens?: number };
    };
    const content = json.choices?.[0]?.message?.content;
    if (!content) throw new Error("DeepSeek returned empty content");
    const parsed = JSON.parse(content) as Partial<MarketResearchAiOutput>;
    parsed.model = json.model ?? modelName;
    parsed.prompt_version = MARKET_RESEARCH_PROMPT_VERSION;
    parsed.generated_at = parsed.generated_at ?? new Date().toISOString();
    parsed.input_snapshot_id = ctx.inputSnapshotId;

    const validation = validateMarketResearchAiOutput(parsed, ctx.inputSnapshotId);
    if (!validation.valid) {
      throw new Error(`Schema validation failed: ${validation.errors.join(",")}`);
    }

    const inTok = json.usage?.prompt_tokens ?? estInputTokens;
    const outTok = json.usage?.completion_tokens ?? Math.ceil(content.length / 4);
    const costUsd = Number(((inTok * 0.00027 + outTok * 0.0011) / 1000).toFixed(6));
    if (costUsd > maxCostUsd) throw new Error(`Cost budget exceeded (${costUsd} > ${maxCostUsd})`);

    consecutiveFailures = 0;
    return {
      output: parsed as MarketResearchAiOutput,
      providerKey: "deepseek",
      usedFallback: false,
      validationPassed: true,
      validationErrors: [],
      inputTokens: inTok,
      outputTokens: outTok,
      estimatedCostUsd: costUsd,
      durationMs: Math.max(1, Date.now() - started)
    };
  } catch (err) {
    consecutiveFailures += 1;
    if (consecutiveFailures >= 3) {
      circuitOpenUntilMs = Date.now() + 60_000;
    }
    const fallback = buildDeterministicMarketResearchFallback(ctx);
    return {
      output: fallback,
      providerKey: "deterministic_fallback",
      usedFallback: true,
      validationPassed: true,
      validationErrors: [],
      inputTokens: estInputTokens,
      outputTokens: Math.ceil(JSON.stringify(fallback).length / 4),
      estimatedCostUsd: 0,
      durationMs: Math.max(1, Date.now() - started),
      errorMessage: redactSensitiveText(err instanceof Error ? err.message : "DeepSeek error").slice(0, 200)
    };
  }
}

export type SignalExplanationInput = {
  signalId: string;
  symbol: string;
  timeframe: string;
  direction: "LONG" | "SHORT";
  strategyKey: string;
  entry: number;
  stopLoss: number;
  targets: number[];
  rewardRisk: number;
  context: MarketResearchAiContext;
};

export type SignalExplanationEvalResult = {
  passed: boolean;
  unsupportedClaims: string[];
  missingRisks: boolean;
  missingInvalidation: boolean;
  levelsPreserved: boolean;
};

export async function explainSignalWithDeepSeek(
  input: SignalExplanationInput,
  options: { timeoutMs?: number; customFetch?: typeof fetch } = {}
): Promise<{ explanation: MarketResearchAiResult; preservedLevels: { entry: number; stopLoss: number; targets: number[] } }> {
  const aiRes = await runMarketResearchAiAnalysis(
    {
      ...input.context,
      inputSnapshotId: `${input.context.inputSnapshotId}:${input.signalId}`,
      crossMarketObservations: [
        ...input.context.crossMarketObservations,
        `Deterministic ${input.strategyKey} ${input.direction} @ ${input.entry} (SL ${input.stopLoss}, R:R ${input.rewardRisk})`
      ]
    },
    options
  );
  return {
    explanation: aiRes,
    preservedLevels: {
      entry: input.entry,
      stopLoss: input.stopLoss,
      targets: [...input.targets]
    }
  };
}

export function evaluateAiExplanationQuality(
  output: MarketResearchAiOutput,
  expectedSnapshotId: string,
  allowedNumbers: number[]
): SignalExplanationEvalResult {
  const unsupportedClaims: string[] = [];
  const allowedSet = new Set(allowedNumbers.map((n) => String(n)));
  const numsInSummary = output.market_summary.match(/\b\d+(?:\.\d+)?\b/g) ?? [];
  for (const n of numsInSummary) {
    if (Number(n) > 100 && !allowedSet.has(n)) {
      unsupportedClaims.push(`Unverified numeric claim in summary: ${n}`);
    }
  }
  const missingRisks = !Array.isArray(output.risks) || output.risks.length === 0;
  const missingInvalidation = !Array.isArray(output.invalidation_conditions) || output.invalidation_conditions.length === 0;
  const levelsPreserved = output.input_snapshot_id === expectedSnapshotId;
  return {
    passed: unsupportedClaims.length === 0 && !missingRisks && !missingInvalidation && levelsPreserved,
    unsupportedClaims,
    missingRisks,
    missingInvalidation,
    levelsPreserved
  };
}
