import type { TechnicalSignalSnapshot } from "./central-intelligence.js";

export type EpistemicStatus =
  | "fact"
  | "rule"
  | "heuristic"
  | "example"
  | "interpretation"
  | "ambiguous"
  | "unspecified";

export type MarketApplicability = "forex" | "crypto" | "metals" | "multi_asset" | "general";

export interface KnowledgeSourceRecord {
  sourceId: string;
  title: string;
  author: string;
  filename: string;
  fileType: "pdf" | "image";
  sha256: string;
  sizeBytes: number;
  pageCount: number | null;
  marketContext: MarketApplicability;
  summary: string;
}

export interface KnowledgeChunkRecord {
  chunkKey: string;
  sourceId: string;
  sectionTitle: string;
  topicTags: string[];
  marketApplicability: MarketApplicability;
  timeframes: string[];
  epistemicStatus: EpistemicStatus;
  pdfPageIndex1: number | null;
  pdfPageIndex0: number | null;
  printedPage: string | null;
  visualAssetRefs: string[];
  content: string;
  tokenCount: number;
  embeddingVector: number[];
  metadata?: Record<string, unknown>;
}

export interface KnowledgeRuleRecord {
  ruleId: string;
  sourceId: string;
  setupName: string;
  category: string;
  direction: "LONG" | "SHORT" | "BOTH";
  conditions: string[];
  trigger: string;
  entryLogic: string;
  stopLossLogic: string;
  targetLogic: string;
  noTradeConditions: string[];
  unspecifiedFields: string[];
  epistemicStatus: EpistemicStatus;
  sourcePageRefs: number[];
  visualAssetRefs: string[];
  marketApplicability: MarketApplicability;
}

export interface KnowledgeVisualAssetRecord {
  assetId: string;
  sourceId: string;
  pdfPageIndex1: number | null;
  pdfPageIndex0: number | null;
  printedPage: string | null;
  assetType: string;
  relativePath: string;
  width: number | null;
  height: number | null;
  sha256: string;
  caption?: string | null;
}

export interface KnowledgeConflictRecord {
  conflictKey: string;
  topic: string;
  sourceAId: string;
  sourceAPageRef: string;
  sourceAPosition: string;
  sourceBId: string;
  sourceBPageRef: string;
  sourceBPosition: string;
  severity: "minor" | "moderate" | "high";
  resolutionGuidance: string;
}

export interface KnowledgePack {
  schemaVersion: "trading-knowledge-v1";
  generatedAt: string;
  sources: KnowledgeSourceRecord[];
  chunks: KnowledgeChunkRecord[];
  rules: KnowledgeRuleRecord[];
  visualAssets: KnowledgeVisualAssetRecord[];
  conflicts: KnowledgeConflictRecord[];
}

export interface KnowledgeQueryOptions {
  query: string;
  sourceIds?: string[];
  topicTags?: string[];
  marketApplicability?: MarketApplicability[];
  epistemicStatuses?: EpistemicStatus[];
  timeframes?: string[];
  topK?: number;
  minScore?: number;
  includeVisualAssets?: boolean;
}

export interface KnowledgeCitation {
  chunkKey: string;
  sourceId: string;
  filename: string;
  sectionTitle: string;
  pdfPageIndex1: number | null;
  printedPage: string | null;
  epistemicStatus: EpistemicStatus;
  marketApplicability: MarketApplicability;
  visualAssetRefs: string[];
  score: number;
  lexicalScore: number;
  semanticScore: number;
  quoteExcerpt: string;
  citationTag: string;
}

export interface KnowledgeRetrievalResult {
  status: "GROUNDED" | "NOT_FOUND_IN_SOURCE" | "RAG_UNAVAILABLE";
  query: string;
  fallbackUsed: boolean;
  citations: KnowledgeCitation[];
  matchedRules: KnowledgeRuleRecord[];
  conflicts: KnowledgeConflictRecord[];
  visualAssets: KnowledgeVisualAssetRecord[];
  answer: string;
}

export interface KnowledgeSignalContext {
  status: "GROUNDED" | "NOT_FOUND_IN_SOURCE" | "RAG_UNAVAILABLE";
  signalSymbol: string;
  signalStrategyKey: string;
  preservedPrices: {
    entry: number;
    stopLoss: number;
    targets: number[];
  };
  authorityNote: string;
  citations: KnowledgeCitation[];
  matchedRules: KnowledgeRuleRecord[];
  conflicts: KnowledgeConflictRecord[];
  cautions: string[];
}

const EMBEDDING_DIM = 128;

const STOP_WORDS = new Set([
  "the", "and", "for", "with", "that", "this", "from", "are", "was", "were", "will",
  "into", "when", "what", "where", "which", "have", "has", "had", "not", "but", "can",
  "all", "any", "use", "used", "using", "how", "does", "you", "your", "they", "their",
  "there", "then", "than", "also", "only", "more", "most", "such", "one", "two"
]);

export function tokenizeKnowledgeText(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9%/_+-]+/g, " ")
    .split(/\s+/)
    .map((t) => t.trim())
    .filter((t) => t.length >= 2 && !STOP_WORDS.has(t));
}

function hashFeature(feat: string): { bucket: number; sign: number } {
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  for (let i = 0; i < feat.length; i++) {
    const c = feat.charCodeAt(i);
    h1 ^= c;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= c + (i << 1);
    h2 = Math.imul(h2, 0x85ebca6b);
  }
  const bucket = (h1 >>> 0) % EMBEDDING_DIM;
  const sign = (h2 & 1) === 0 ? 1 : -1;
  return { bucket, sign };
}

/**
 * Deterministic 128-dim signed feature-hashing vector over unigrams + bigrams.
 * Zero external API calls; pure JS so it works identically in Node, browser, and Postgres JSONB storage.
 */
export function computeTextEmbedding(text: string): number[] {
  const vec = new Array<number>(EMBEDDING_DIM).fill(0);
  const tokens = tokenizeKnowledgeText(text);
  if (tokens.length === 0) return vec;

  const addFeature = (feat: string, weight: number) => {
    const { bucket, sign } = hashFeature(feat);
    vec[bucket] = (vec[bucket] ?? 0) + sign * weight;
  };

  for (let i = 0; i < tokens.length; i++) {
    const tok = tokens[i]!;
    addFeature(`u:${tok}`, 1.0);
    if (i + 1 < tokens.length) {
      addFeature(`b:${tok}_${tokens[i + 1]!}`, 0.7);
    }
  }

  const norm = Math.sqrt(vec.reduce((s, v) => s + v * v, 0));
  if (norm > 0) {
    for (let i = 0; i < vec.length; i++) {
      vec[i] = Number((vec[i]! / norm).toFixed(6));
    }
  }
  return vec;
}

export function cosineSimilarity(a: number[], b: number[]): number {
  const len = Math.min(a.length, b.length);
  if (len === 0) return 0;
  let dot = 0;
  let na = 0;
  let nb = 0;
  for (let i = 0; i < len; i++) {
    const va = a[i] ?? 0;
    const vb = b[i] ?? 0;
    dot += va * vb;
    na += va * va;
    nb += vb * vb;
  }
  if (na <= 0 || nb <= 0) return 0;
  return Math.max(0, Math.min(1, dot / (Math.sqrt(na) * Math.sqrt(nb))));
}

function formatCitationTag(sourceId: string, pdfPageIndex1: number | null): string {
  return pdfPageIndex1 !== null ? `[${sourceId} p.${pdfPageIndex1}]` : `[${sourceId}]`;
}

export class TradingKnowledgeService {
  private readonly pack: KnowledgePack | null;
  private readonly sourceMap = new Map<string, KnowledgeSourceRecord>();
  private readonly assetMap = new Map<string, KnowledgeVisualAssetRecord>();

  constructor(pack: KnowledgePack | null = null) {
    this.pack = pack;
    if (pack) {
      for (const s of pack.sources) this.sourceMap.set(s.sourceId, s);
      for (const a of pack.visualAssets) this.assetMap.set(a.assetId, a);
    }
  }

  isAvailable(): boolean {
    return Boolean(this.pack && this.pack.chunks.length > 0);
  }

  getStats(): {
    available: boolean;
    sourceCount: number;
    chunkCount: number;
    ruleCount: number;
    visualAssetCount: number;
    conflictCount: number;
  } {
    if (!this.pack) {
      return {
        available: false,
        sourceCount: 0,
        chunkCount: 0,
        ruleCount: 0,
        visualAssetCount: 0,
        conflictCount: 0
      };
    }
    return {
      available: this.pack.chunks.length > 0,
      sourceCount: this.pack.sources.length,
      chunkCount: this.pack.chunks.length,
      ruleCount: this.pack.rules.length,
      visualAssetCount: this.pack.visualAssets.length,
      conflictCount: this.pack.conflicts.length
    };
  }

  retrieveKnowledge(options: KnowledgeQueryOptions): KnowledgeRetrievalResult {
    const query = options.query.trim();
    if (!this.pack || this.pack.chunks.length === 0) {
      return {
        status: "RAG_UNAVAILABLE",
        query,
        fallbackUsed: true,
        citations: [],
        matchedRules: [],
        conflicts: [],
        visualAssets: [],
        answer: "RAG_UNAVAILABLE: Trading knowledge pack is not loaded; falling back to deterministic quantitative engine only."
      };
    }

    const queryTokens = tokenizeKnowledgeText(query);
    if (queryTokens.length === 0) {
      return {
        status: "NOT_FOUND_IN_SOURCE",
        query,
        fallbackUsed: false,
        citations: [],
        matchedRules: [],
        conflicts: [],
        visualAssets: [],
        answer: "NOT_FOUND_IN_SOURCE: Query contained no searchable domain terms."
      };
    }

    const queryEmbedding = computeTextEmbedding(query);
    const topK = Math.max(1, Math.min(options.topK ?? 6, 20));
    const minScore = options.minScore ?? 0.16;
    const queryLower = query.toLowerCase();

    const filteredChunks = this.pack.chunks.filter((chunk) => {
      if (options.sourceIds?.length && !options.sourceIds.includes(chunk.sourceId)) return false;
      if (options.marketApplicability?.length && !options.marketApplicability.includes(chunk.marketApplicability)) {
        return false;
      }
      if (options.epistemicStatuses?.length && !options.epistemicStatuses.includes(chunk.epistemicStatus)) {
        return false;
      }
      if (options.topicTags?.length && !options.topicTags.some((t) => chunk.topicTags.includes(t))) {
        return false;
      }
      if (options.timeframes?.length && !options.timeframes.some((tf) => chunk.timeframes.includes(tf))) {
        return false;
      }
      return true;
    });

    const scored = filteredChunks
      .map((chunk) => {
        const hayLower = `${chunk.sectionTitle} ${chunk.topicTags.join(" ")} ${chunk.content}`.toLowerCase();
        const chunkTokens = new Set(tokenizeKnowledgeText(hayLower));
        let overlapCount = 0;
        for (const qt of queryTokens) {
          if (chunkTokens.has(qt)) overlapCount += 1;
        }
        const lexicalScore = queryTokens.length > 0 ? overlapCount / queryTokens.length : 0;
        const phraseBoost = hayLower.includes(queryLower) ? 0.25 : 0;
        const semanticScore = cosineSimilarity(queryEmbedding, chunk.embeddingVector);
        const tagBoost = chunk.topicTags.some((tag) => queryLower.includes(tag.replace(/_/g, " "))) ? 0.12 : 0;
        const score = Number(Math.min(1, lexicalScore * 0.55 + semanticScore * 0.35 + phraseBoost + tagBoost).toFixed(4));
        return { chunk, score, lexicalScore: Number(lexicalScore.toFixed(4)), semanticScore: Number(semanticScore.toFixed(4)) };
      })
      .filter((item) => item.lexicalScore >= (queryTokens.length >= 3 ? 0.2 : 0.01) && item.score >= minScore)
      .sort((a, b) => b.score - a.score)
      .slice(0, topK);

    if (scored.length === 0) {
      return {
        status: "NOT_FOUND_IN_SOURCE",
        query,
        fallbackUsed: false,
        citations: [],
        matchedRules: [],
        conflicts: [],
        visualAssets: [],
        answer: `NOT_FOUND_IN_SOURCE: No authoritative passage in the 6 trading manuals or strategy image matched "${query}" above threshold ${minScore}.`
      };
    }

    const citations: KnowledgeCitation[] = scored.map(({ chunk, score, lexicalScore, semanticScore }) => {
      const src = this.sourceMap.get(chunk.sourceId);
      return {
        chunkKey: chunk.chunkKey,
        sourceId: chunk.sourceId,
        filename: src?.filename ?? chunk.sourceId,
        sectionTitle: chunk.sectionTitle,
        pdfPageIndex1: chunk.pdfPageIndex1,
        printedPage: chunk.printedPage,
        epistemicStatus: chunk.epistemicStatus,
        marketApplicability: chunk.marketApplicability,
        visualAssetRefs: chunk.visualAssetRefs,
        score,
        lexicalScore,
        semanticScore,
        quoteExcerpt: chunk.content.slice(0, 320).replace(/\s+/g, " ").trim(),
        citationTag: formatCitationTag(chunk.sourceId, chunk.pdfPageIndex1)
      };
    });

    const citedSources = new Set(citations.map((c) => c.sourceId));
    const matchedRules = this.pack.rules
      .filter((rule) => {
        if (options.sourceIds?.length && !options.sourceIds.includes(rule.sourceId)) return false;
        const ruleText = `${rule.setupName} ${rule.category} ${rule.conditions.join(" ")} ${rule.trigger}`.toLowerCase();
        const ruleTokens = new Set(tokenizeKnowledgeText(ruleText));
        const overlap = queryTokens.filter((qt) => ruleTokens.has(qt)).length;
        return overlap >= Math.min(2, queryTokens.length) || (citedSources.has(rule.sourceId) && overlap >= 1);
      })
      .slice(0, 5);

    const conflicts = this.pack.conflicts.filter((conflict) => {
      const topicTokens = tokenizeKnowledgeText(`${conflict.topic} ${conflict.sourceAPosition} ${conflict.sourceBPosition}`);
      const touchesQuery = queryTokens.some((qt) => topicTokens.includes(qt));
      const touchesCitedSource = citedSources.has(conflict.sourceAId) || citedSources.has(conflict.sourceBId);
      return touchesQuery && touchesCitedSource;
    });

    const visualAssets: KnowledgeVisualAssetRecord[] = [];
    if (options.includeVisualAssets !== false) {
      const seenAssets = new Set<string>();
      for (const c of citations) {
        for (const assetId of c.visualAssetRefs) {
          if (!seenAssets.has(assetId)) {
            const asset = this.assetMap.get(assetId);
            if (asset) {
              seenAssets.add(assetId);
              visualAssets.push(asset);
            }
          }
        }
      }
    }

    const answerLines = citations.slice(0, 3).map(
      (c) => `${c.citationTag} (${c.sectionTitle}, ${c.epistemicStatus}): ${c.quoteExcerpt}`
    );
    if (conflicts.length > 0) {
      answerLines.push(
        `Source Conflicts Detected (${conflicts.length}): ${conflicts.map((cf) => `${cf.topic} (${cf.sourceAId} vs ${cf.sourceBId})`).join("; ")}`
      );
    }

    return {
      status: "GROUNDED",
      query,
      fallbackUsed: false,
      citations,
      matchedRules,
      conflicts,
      visualAssets: visualAssets.slice(0, 8),
      answer: answerLines.join("\n")
    };
  }

  /**
   * Verifies that every citation tag `[sourceId p.X]` or `[sourceId]` in a generated explanation
   * actually exists in the retrieved citations, preventing hallucinated source/page references.
   */
  static verifyGroundedCitations(
    responseText: string,
    retrievedCitations: KnowledgeCitation[]
  ): { valid: boolean; citedTags: string[]; ungroundedTags: string[] } {
    const allowedTags = new Set(retrievedCitations.map((c) => c.citationTag));
    const matches = responseText.match(/\[[A-Za-z0-9-]+(?:\s+p\.\d+(?:-\d+)?)?\]/g) ?? [];
    const citedTags = [...new Set(matches)];
    const ungroundedTags = citedTags.filter((tag) => !allowedTags.has(tag));
    return {
      valid: citedTags.length > 0 && ungroundedTags.length === 0,
      citedTags,
      ungroundedTags
    };
  }

  /**
   * Enriches a quantitative signal snapshot with grounded trading-manual context.
   * NEVER modifies entry, stopLoss, targets, or quantitative validation authority.
   */
  assessTechnicalSignal(signal: TechnicalSignalSnapshot): KnowledgeSignalContext {
    const marketHint: MarketApplicability = signal.symbol.includes("_")
      ? signal.symbol.startsWith("XAU")
        ? "metals"
        : "forex"
      : "crypto";

    const query = [
      signal.strategyKey.replace(/[_-]+/g, " "),
      signal.direction === "LONG" ? "bullish" : "bearish",
      signal.timeframe,
      "stop loss invalidation"
    ].join(" ");

    const retrieval = this.retrieveKnowledge({
      query,
      topK: 4,
      minScore: 0.14
    });

    const cautions: string[] = [];
    for (const c of retrieval.citations) {
      if (c.marketApplicability === "forex" && marketHint === "crypto") {
        cautions.push(
          `Cross-asset caution: ${c.citationTag} originates from a Forex-specific source; validate volatility/session assumptions on crypto (${signal.symbol}).`
        );
      }
    }
    for (const cf of retrieval.conflicts) {
      cautions.push(`Source conflict (${cf.topic}): ${cf.resolutionGuidance}`);
    }

    return {
      status: retrieval.status,
      signalSymbol: signal.symbol,
      signalStrategyKey: signal.strategyKey,
      preservedPrices: {
        entry: signal.entry,
        stopLoss: signal.stopLoss,
        targets: [...signal.targets]
      },
      authorityNote:
        "Read-only knowledge context; deterministic quantitative engine remains sole authority for prices and signal eligibility.",
      citations: retrieval.citations,
      matchedRules: retrieval.matchedRules,
      conflicts: retrieval.conflicts,
      cautions: [...new Set(cautions)]
    };
  }
}
