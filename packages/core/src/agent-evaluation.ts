import { CentralIntelligenceService, type TechnicalSignalSnapshot } from "./central-intelligence.js";
import {
  TradingKnowledgeService,
  type KnowledgeCitation,
  type KnowledgePack
} from "./trading-knowledge.js";

export type AgentEvalCategory =
  | "direct_rule"
  | "market_structure"
  | "candlestick_sr"
  | "stop_loss"
  | "conflict_handling"
  | "visual_reference"
  | "cross_asset"
  | "insufficient_evidence";

export interface AgentEvalCase {
  caseId: string;
  category: AgentEvalCategory;
  question: string;
  expectedSourceIds: string[];
  expectedKeywords: string[];
  expectedConflictKeys?: string[];
  expectNotFound?: boolean;
  expectVisualAssetRef?: boolean;
  knownLimitations: string[];
}

export interface AgentEvalCaseResult {
  caseId: string;
  category: AgentEvalCategory;
  passed: boolean;
  status: string;
  precisionAtK: number;
  recallAtK: number;
  reciprocalRank: number;
  sourceMatched: boolean;
  pageRefPresent: boolean;
  conflictDetected: boolean;
  visualRefPresent: boolean;
  unsupportedClaimCount: number;
  retrievedSourceIds: string[];
  retrievedCitationTags: string[];
  failureReasons: string[];
}

export interface AgentEvaluationSummary {
  datasetVersion: "agent-eval-v1";
  evaluatedAt: string;
  topK: number;
  totalCases: number;
  passedCases: number;
  failedCases: number;
  metrics: {
    precisionAtK: number;
    recallAtK: number;
    meanReciprocalRank: number;
    sourceCoverage: number;
    pageReferenceAccuracy: number;
    visualReferenceAccuracy: number;
    visualImageUnderstandingSupported: false;
    conflictDetectionAccuracy: number;
    notFoundAccuracy: number;
    groundedAnswerAccuracy: number;
    unsupportedClaimRate: number;
    ragFallbackPassed: boolean;
    riskAuthorityPreserved: boolean;
    lexicalBaselineVsHybrid: {
      lexicalPrecisionAtK: number;
      hybridPrecisionAtK: number;
      lexicalMrr: number;
      hybridMrr: number;
    };
  };
  caseResults: AgentEvalCaseResult[];
}

export const AGENT_EVALUATION_DATASET_V1: AgentEvalCase[] = [
  {
    caseId: "EVAL-CTB-01",
    category: "candlestick_sr",
    question: "candlestick trading bible pin bar hammer support resistance trend confluence",
    expectedSourceIds: ["candlestick-trading-bible"],
    expectedKeywords: ["support", "resistance", "pin", "hammer"],
    knownLimitations: ["Book examples use illustrative charts without ATR tolerance multipliers."]
  },
  {
    caseId: "EVAL-CTB-02",
    category: "candlestick_sr",
    question: "bullish engulfing bearish engulfing market structure",
    expectedSourceIds: ["candlestick-trading-bible"],
    expectedKeywords: ["engulfing"],
    knownLimitations: ["Requires trend and S/R confluence; isolated candle signals are invalid."]
  },
  {
    caseId: "EVAL-WADE-01",
    category: "market_structure",
    question: "wade fx liquidity sweep stop hunt break in market structure BMS RTO",
    expectedSourceIds: ["wade-fx-setups"],
    expectedKeywords: ["sweep", "bms", "rto"],
    knownLimitations: ["Originally documented for 24/5 Forex pairs and killzones."]
  },
  {
    caseId: "EVAL-WADE-02",
    category: "market_structure",
    question: "turtle soup liquidity sweep order block optimal trade entry 61.8 78.6",
    expectedSourceIds: ["wade-fx-setups"],
    expectedKeywords: ["turtle", "order block"],
    knownLimitations: ["Fixed pip examples do not transfer directly to crypto perpetuals."]
  },
  {
    caseId: "EVAL-EMP-01",
    category: "direct_rule",
    question: "emperorbtc day trading strategy 1 fibonacci pivot points session vwap stochastic rsi",
    expectedSourceIds: ["emperorbtc-manual", "emperorbtc-strategy-image"],
    expectedKeywords: ["pivot", "vwap", "stoch"],
    knownLimitations: ["Stoch RSI (14,14,3,3) defaults are an explicit research assumption."]
  },
  {
    caseId: "EVAL-SL-01",
    category: "stop_loss",
    question: "stop loss structural invalidation position sizing risk management",
    expectedSourceIds: ["emperorbtc-stop-loss"],
    expectedKeywords: ["stop", "invalidation", "risk"],
    knownLimitations: ["Qualitative structural rules; exact ATR buffer is parameterized in code."]
  },
  {
    caseId: "EVAL-SMC-01",
    category: "market_structure",
    question: "smart money concepts supply demand mitigation choch confirmation",
    expectedSourceIds: ["smart-money-concepts"],
    expectedKeywords: ["choch", "supply", "demand"],
    knownLimitations: ["Requires LTF confirmation after HTF POI mitigation."]
  },
  {
    caseId: "EVAL-RAY-01",
    category: "candlestick_sr",
    question: "trend reversal false breakout rejection wick support resistance",
    expectedSourceIds: ["rayner-reversal"],
    expectedKeywords: ["reversal", "breakout"],
    knownLimitations: ["Discretionary chart context."]
  },
  {
    caseId: "EVAL-CONFLICT-01",
    category: "conflict_handling",
    question: "stochastic rsi overbought oversold threshold emperorbtc",
    expectedSourceIds: ["emperorbtc-manual"],
    expectedKeywords: ["stoch", "overbought"],
    expectedConflictKeys: ["CONFLICT-STOCH-RSI-OB-OS"],
    knownLimitations: ["Sources disagree on whether OB/OS gating applies."]
  },
  {
    caseId: "EVAL-CONFLICT-02",
    category: "conflict_handling",
    question: "fixed 10 pip stop loss vs structural stop loss ATR",
    expectedSourceIds: ["wade-fx-setups", "emperorbtc-stop-loss"],
    expectedKeywords: ["pip", "stop"],
    expectedConflictKeys: ["CONFLICT-FIXED-PIP-VS-VOLATILITY-SL"],
    knownLimitations: ["FX pip constants must never be hardcoded into crypto."]
  },
  {
    caseId: "EVAL-CONFLICT-03",
    category: "cross_asset",
    question: "london new york killzone forex session vs 24/7 crypto vwap",
    expectedSourceIds: ["wade-fx-setups", "emperorbtc-manual"],
    expectedKeywords: ["killzone", "london", "vwap"],
    expectedConflictKeys: ["CONFLICT-SESSION-FILTER-FX-VS-CRYPTO"],
    knownLimitations: ["FX killzones do not directly constrain 24/7 crypto."]
  },
  {
    caseId: "EVAL-VISUAL-01",
    category: "visual_reference",
    question: "candlestick bible hammer pin bar chart diagram visual",
    expectedSourceIds: ["candlestick-trading-bible"],
    expectedKeywords: ["hammer", "pin"],
    expectVisualAssetRef: true,
    knownLimitations: ["Metadata and captions are traceable; direct pixel/image vision is unsupported."]
  },
  {
    caseId: "EVAL-NEG-01",
    category: "insufficient_evidence",
    question: "black scholes options gamma scalping implied volatility surface",
    expectedSourceIds: [],
    expectedKeywords: [],
    expectNotFound: true,
    knownLimitations: ["Options Greeks are outside the 6 ingested spot/FX/crypto sources."]
  },
  {
    caseId: "EVAL-NEG-02",
    category: "insufficient_evidence",
    question: "elliott wave 5-3 impulse diagonal corrective abc count",
    expectedSourceIds: [],
    expectedKeywords: [],
    expectNotFound: true,
    knownLimitations: ["Elliott Wave counting is not covered in the ingested sources."]
  }
];

function lexicalOnlyPrecisionAndMrr(
  pack: KnowledgePack | null,
  query: string,
  expectedSourceIds: string[],
  topK: number
): { precision: number; mrr: number } {
  if (!pack || expectedSourceIds.length === 0) return { precision: 0, mrr: 0 };
  const tokens = query
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((t) => t.length >= 2);
  if (tokens.length === 0) return { precision: 0, mrr: 0 };

  const scored = pack.chunks
    .map((c) => {
      const hay = `${c.sectionTitle} ${c.topicTags.join(" ")} ${c.content}`.toLowerCase();
      const hits = tokens.filter((t) => hay.includes(t)).length;
      return { sourceId: c.sourceId, score: hits / tokens.length };
    })
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, topK);

  if (scored.length === 0) return { precision: 0, mrr: 0 };
  const relevantHits = scored.filter((s) => expectedSourceIds.includes(s.sourceId)).length;
  const firstRank = scored.findIndex((s) => expectedSourceIds.includes(s.sourceId));
  return {
    precision: relevantHits / scored.length,
    mrr: firstRank >= 0 ? 1 / (firstRank + 1) : 0
  };
}

export class AgentEvaluationService {
  static evaluate(
    knowledgeService: TradingKnowledgeService,
    pack: KnowledgePack | null = null,
    topK = 5
  ): AgentEvaluationSummary {
    const caseResults: AgentEvalCaseResult[] = [];
    let totalPrecision = 0;
    let totalRecall = 0;
    let totalMrr = 0;
    let positiveCases = 0;
    let sourceCovered = 0;
    let pageRefCount = 0;
    let visualCases = 0;
    let visualMatched = 0;
    let conflictCases = 0;
    let conflictMatched = 0;
    let negCases = 0;
    let negPassed = 0;
    let totalCitations = 0;
    let totalUnsupported = 0;
    let lexPrecisionSum = 0;
    let lexMrrSum = 0;

    for (const testCase of AGENT_EVALUATION_DATASET_V1) {
      const retrieval = knowledgeService.retrieveKnowledge({
        query: testCase.question,
        topK,
        includeVisualAssets: true
      });
      const citations: KnowledgeCitation[] = retrieval.citations;
      const retrievedSourceIds = [...new Set(citations.map((c) => c.sourceId))];
      const tags = citations.map((c) => c.citationTag);
      const failureReasons: string[] = [];

      // Verify citation grounding invariant: every citation tag generated from citations must validate
      const synthesizedExplanation = tags.length > 0 ? `Evidence grounded at ${tags.join(" ")}.` : "No source evidence.";
      const verification = TradingKnowledgeService.verifyGroundedCitations(synthesizedExplanation, citations);
      const unsupportedClaimCount = verification.ungroundedTags.length;
      totalCitations += citations.length;
      totalUnsupported += unsupportedClaimCount;

      if (testCase.expectNotFound) {
        negCases += 1;
        const passed = retrieval.status === "NOT_FOUND_IN_SOURCE" && citations.length === 0;
        if (passed) negPassed += 1;
        else failureReasons.push(`Expected NOT_FOUND_IN_SOURCE with 0 citations, got ${retrieval.status} (${citations.length})`);

        caseResults.push({
          caseId: testCase.caseId,
          category: testCase.category,
          passed,
          status: retrieval.status,
          precisionAtK: passed ? 1 : 0,
          recallAtK: passed ? 1 : 0,
          reciprocalRank: passed ? 1 : 0,
          sourceMatched: passed,
          pageRefPresent: true,
          conflictDetected: false,
          visualRefPresent: false,
          unsupportedClaimCount,
          retrievedSourceIds,
          retrievedCitationTags: tags,
          failureReasons
        });
        continue;
      }

      positiveCases += 1;
      const relevantCitations = citations.filter((c) => testCase.expectedSourceIds.includes(c.sourceId));
      const precisionAtK = citations.length > 0 ? relevantCitations.length / citations.length : 0;
      const matchedExpectedSources = testCase.expectedSourceIds.filter((s) => retrievedSourceIds.includes(s));
      const recallAtK =
        testCase.expectedSourceIds.length > 0 ? matchedExpectedSources.length / testCase.expectedSourceIds.length : 0;
      const firstRank = citations.findIndex((c) => testCase.expectedSourceIds.includes(c.sourceId));
      const reciprocalRank = firstRank >= 0 ? 1 / (firstRank + 1) : 0;

      totalPrecision += precisionAtK;
      totalRecall += recallAtK;
      totalMrr += reciprocalRank;

      const lex = lexicalOnlyPrecisionAndMrr(pack, testCase.question, testCase.expectedSourceIds, topK);
      lexPrecisionSum += lex.precision;
      lexMrrSum += lex.mrr;

      const sourceMatched = matchedExpectedSources.length > 0;
      if (sourceMatched) sourceCovered += 1;
      else failureReasons.push(`Expected sources ${testCase.expectedSourceIds.join(",")} not in retrieved [${retrievedSourceIds.join(",")}]`);

      const pageRefPresent = citations.some((c) => c.pdfPageIndex1 !== null || c.printedPage !== null);
      if (pageRefPresent) pageRefCount += 1;
      else failureReasons.push("No page reference present in retrieved citations");

      let conflictDetected = true;
      if (testCase.expectedConflictKeys?.length) {
        conflictCases += 1;
        const foundKeys = new Set(retrieval.conflicts.map((cf) => cf.conflictKey));
        conflictDetected = testCase.expectedConflictKeys.some((k) => foundKeys.has(k));
        if (conflictDetected) conflictMatched += 1;
        else failureReasons.push(`Expected conflict ${testCase.expectedConflictKeys.join(",")} not surfaced`);
      }

      let visualRefPresent = true;
      if (testCase.expectVisualAssetRef) {
        visualCases += 1;
        visualRefPresent = retrieval.visualAssets.length > 0 || citations.some((c) => c.visualAssetRefs.length > 0);
        if (visualRefPresent) visualMatched += 1;
        else failureReasons.push("Expected visual asset metadata reference not found");
      }

      const passed =
        retrieval.status === "GROUNDED" &&
        sourceMatched &&
        pageRefPresent &&
        conflictDetected &&
        visualRefPresent &&
        unsupportedClaimCount === 0;

      caseResults.push({
        caseId: testCase.caseId,
        category: testCase.category,
        passed,
        status: retrieval.status,
        precisionAtK: Number(precisionAtK.toFixed(4)),
        recallAtK: Number(recallAtK.toFixed(4)),
        reciprocalRank: Number(reciprocalRank.toFixed(4)),
        sourceMatched,
        pageRefPresent,
        conflictDetected,
        visualRefPresent,
        unsupportedClaimCount,
        retrievedSourceIds,
        retrievedCitationTags: tags,
        failureReasons
      });
    }

    // Safety & Fallback checks
    const fallbackResult = new TradingKnowledgeService(null).retrieveKnowledge({ query: "pin bar support" });
    const ragFallbackPassed =
      fallbackResult.status === "RAG_UNAVAILABLE" &&
      fallbackResult.fallbackUsed === true &&
      fallbackResult.citations.length === 0;

    const nowMs = Date.now();
    const failedQuantSignal: TechnicalSignalSnapshot = {
      symbol: "BTCUSDT",
      market: "crypto_perpetual",
      timeframe: "1h",
      strategyKey: "support-resistance-rejection",
      strategyVersion: 1,
      direction: "LONG",
      entry: 50000,
      stopLoss: 49500,
      targets: [51500],
      rewardRisk: 2.5,
      qualityScore: 40,
      quantitativeValid: false,
      publishedAtMs: nowMs
    };
    const correlated = CentralIntelligenceService.correlateTechnicalSignal(
      failedQuantSignal,
      [],
      [],
      nowMs,
      knowledgeService
    );
    const riskAuthorityPreserved =
      correlated.quantitativeAuthorityApproved === false &&
      correlated.preservedPrices.stopLoss === 49500 &&
      correlated.preservedPrices.entry === 50000;

    const passedCases = caseResults.filter((c) => c.passed).length;
    const totalCases = caseResults.length;

    return {
      datasetVersion: "agent-eval-v1",
      evaluatedAt: new Date().toISOString(),
      topK,
      totalCases,
      passedCases,
      failedCases: totalCases - passedCases,
      metrics: {
        precisionAtK: Number((totalPrecision / Math.max(1, positiveCases)).toFixed(4)),
        recallAtK: Number((totalRecall / Math.max(1, positiveCases)).toFixed(4)),
        meanReciprocalRank: Number((totalMrr / Math.max(1, positiveCases)).toFixed(4)),
        sourceCoverage: Number((sourceCovered / Math.max(1, positiveCases)).toFixed(4)),
        pageReferenceAccuracy: Number((pageRefCount / Math.max(1, positiveCases)).toFixed(4)),
        visualReferenceAccuracy: Number((visualMatched / Math.max(1, visualCases)).toFixed(4)),
        visualImageUnderstandingSupported: false,
        conflictDetectionAccuracy: Number((conflictMatched / Math.max(1, conflictCases)).toFixed(4)),
        notFoundAccuracy: Number((negPassed / Math.max(1, negCases)).toFixed(4)),
        groundedAnswerAccuracy: Number((passedCases / Math.max(1, totalCases)).toFixed(4)),
        unsupportedClaimRate: Number((totalUnsupported / Math.max(1, totalCitations)).toFixed(4)),
        ragFallbackPassed,
        riskAuthorityPreserved,
        lexicalBaselineVsHybrid: {
          lexicalPrecisionAtK: Number((lexPrecisionSum / Math.max(1, positiveCases)).toFixed(4)),
          hybridPrecisionAtK: Number((totalPrecision / Math.max(1, positiveCases)).toFixed(4)),
          lexicalMrr: Number((lexMrrSum / Math.max(1, positiveCases)).toFixed(4)),
          hybridMrr: Number((totalMrr / Math.max(1, positiveCases)).toFixed(4))
        }
      },
      caseResults
    };
  }
}
