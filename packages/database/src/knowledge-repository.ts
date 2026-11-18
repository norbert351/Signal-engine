import { asc, eq } from "drizzle-orm";
import { db } from "./index.js";

export interface KnowledgeSourceInput {
  sourceId: string;
  title: string;
  author: string;
  filename: string;
  fileType: "pdf" | "image";
  sha256: string;
  sizeBytes: number;
  pageCount: number | null;
  marketContext: string;
  summary: string;
}

export interface KnowledgeChunkInput {
  chunkKey: string;
  sourceId: string;
  sectionTitle: string;
  topicTags: string[];
  marketApplicability: string;
  timeframes: string[];
  epistemicStatus: string;
  pdfPageIndex1: number | null;
  pdfPageIndex0: number | null;
  printedPage: string | null;
  visualAssetRefs: string[];
  content: string;
  tokenCount: number;
  embeddingVector: number[];
  metadata?: Record<string, unknown>;
}

export interface KnowledgeRuleInput {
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
  epistemicStatus: string;
  sourcePageRefs: number[];
  visualAssetRefs: string[];
  marketApplicability: string;
}

export interface KnowledgeVisualAssetInput {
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

export interface KnowledgeConflictInput {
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

export interface KnowledgePackInput {
  schemaVersion: "trading-knowledge-v1";
  generatedAt: string;
  sources: KnowledgeSourceInput[];
  chunks: KnowledgeChunkInput[];
  rules: KnowledgeRuleInput[];
  visualAssets: KnowledgeVisualAssetInput[];
  conflicts: KnowledgeConflictInput[];
}
import {
  knowledgeChunks,
  knowledgeConflicts,
  knowledgeRules,
  knowledgeSources,
  knowledgeVisualAssets
} from "./schema.js";

export async function upsertKnowledgePack(pack: KnowledgePackInput) {
  return db.transaction(async (tx) => {
    for (const src of pack.sources) {
      await tx
        .insert(knowledgeSources)
        .values({
          sourceId: src.sourceId,
          title: src.title,
          author: src.author,
          filename: src.filename,
          fileType: src.fileType,
          sha256: src.sha256,
          sizeBytes: src.sizeBytes,
          pageCount: src.pageCount,
          marketContext: src.marketContext,
          summary: src.summary
        })
        .onConflictDoUpdate({
          target: knowledgeSources.sourceId,
          set: {
            title: src.title,
            author: src.author,
            filename: src.filename,
            fileType: src.fileType,
            sha256: src.sha256,
            sizeBytes: src.sizeBytes,
            pageCount: src.pageCount,
            marketContext: src.marketContext,
            summary: src.summary,
            updatedAt: new Date()
          }
        });
    }

    for (const chunk of pack.chunks) {
      await tx
        .insert(knowledgeChunks)
        .values({
          chunkKey: chunk.chunkKey,
          sourceId: chunk.sourceId,
          sectionTitle: chunk.sectionTitle,
          topicTags: chunk.topicTags,
          marketApplicability: chunk.marketApplicability,
          timeframes: chunk.timeframes,
          epistemicStatus: chunk.epistemicStatus,
          pdfPageIndex1: chunk.pdfPageIndex1,
          pdfPageIndex0: chunk.pdfPageIndex0,
          printedPage: chunk.printedPage,
          visualAssetRefs: chunk.visualAssetRefs,
          content: chunk.content,
          tokenCount: chunk.tokenCount,
          embeddingVector: chunk.embeddingVector,
          metadata: chunk.metadata ?? {}
        })
        .onConflictDoUpdate({
          target: knowledgeChunks.chunkKey,
          set: {
            sectionTitle: chunk.sectionTitle,
            topicTags: chunk.topicTags,
            marketApplicability: chunk.marketApplicability,
            timeframes: chunk.timeframes,
            epistemicStatus: chunk.epistemicStatus,
            pdfPageIndex1: chunk.pdfPageIndex1,
            pdfPageIndex0: chunk.pdfPageIndex0,
            printedPage: chunk.printedPage,
            visualAssetRefs: chunk.visualAssetRefs,
            content: chunk.content,
            tokenCount: chunk.tokenCount,
            embeddingVector: chunk.embeddingVector,
            metadata: chunk.metadata ?? {}
          }
        });
    }

    for (const rule of pack.rules) {
      await tx
        .insert(knowledgeRules)
        .values({
          ruleId: rule.ruleId,
          sourceId: rule.sourceId,
          setupName: rule.setupName,
          category: rule.category,
          direction: rule.direction,
          conditions: rule.conditions,
          trigger: rule.trigger,
          entryLogic: rule.entryLogic,
          stopLossLogic: rule.stopLossLogic,
          targetLogic: rule.targetLogic,
          noTradeConditions: rule.noTradeConditions,
          unspecifiedFields: rule.unspecifiedFields,
          epistemicStatus: rule.epistemicStatus,
          sourcePageRefs: rule.sourcePageRefs,
          visualAssetRefs: rule.visualAssetRefs,
          marketApplicability: rule.marketApplicability
        })
        .onConflictDoUpdate({
          target: knowledgeRules.ruleId,
          set: {
            setupName: rule.setupName,
            category: rule.category,
            direction: rule.direction,
            conditions: rule.conditions,
            trigger: rule.trigger,
            entryLogic: rule.entryLogic,
            stopLossLogic: rule.stopLossLogic,
            targetLogic: rule.targetLogic,
            noTradeConditions: rule.noTradeConditions,
            unspecifiedFields: rule.unspecifiedFields,
            epistemicStatus: rule.epistemicStatus,
            sourcePageRefs: rule.sourcePageRefs,
            visualAssetRefs: rule.visualAssetRefs,
            marketApplicability: rule.marketApplicability
          }
        });
    }

    for (const asset of pack.visualAssets) {
      await tx
        .insert(knowledgeVisualAssets)
        .values({
          assetId: asset.assetId,
          sourceId: asset.sourceId,
          pdfPageIndex1: asset.pdfPageIndex1,
          pdfPageIndex0: asset.pdfPageIndex0,
          printedPage: asset.printedPage,
          assetType: asset.assetType,
          relativePath: asset.relativePath,
          width: asset.width,
          height: asset.height,
          sha256: asset.sha256,
          caption: asset.caption ?? null
        })
        .onConflictDoUpdate({
          target: knowledgeVisualAssets.assetId,
          set: {
            relativePath: asset.relativePath,
            width: asset.width,
            height: asset.height,
            sha256: asset.sha256,
            caption: asset.caption ?? null
          }
        });
    }

    for (const conflict of pack.conflicts) {
      await tx
        .insert(knowledgeConflicts)
        .values({
          conflictKey: conflict.conflictKey,
          topic: conflict.topic,
          sourceAId: conflict.sourceAId,
          sourceAPageRef: conflict.sourceAPageRef,
          sourceAPosition: conflict.sourceAPosition,
          sourceBId: conflict.sourceBId,
          sourceBPageRef: conflict.sourceBPageRef,
          sourceBPosition: conflict.sourceBPosition,
          severity: conflict.severity,
          resolutionGuidance: conflict.resolutionGuidance
        })
        .onConflictDoUpdate({
          target: knowledgeConflicts.conflictKey,
          set: {
            topic: conflict.topic,
            sourceAPosition: conflict.sourceAPosition,
            sourceBPosition: conflict.sourceBPosition,
            severity: conflict.severity,
            resolutionGuidance: conflict.resolutionGuidance
          }
        });
    }

    return {
      sources: pack.sources.length,
      chunks: pack.chunks.length,
      rules: pack.rules.length,
      visualAssets: pack.visualAssets.length,
      conflicts: pack.conflicts.length
    };
  });
}

export async function loadKnowledgePackFromDb(): Promise<KnowledgePackInput | null> {
  const [sourcesRows, chunksRows, rulesRows, assetsRows, conflictsRows] = await Promise.all([
    db.select().from(knowledgeSources).orderBy(asc(knowledgeSources.sourceId)),
    db.select().from(knowledgeChunks).orderBy(asc(knowledgeChunks.sourceId), asc(knowledgeChunks.pdfPageIndex1)),
    db.select().from(knowledgeRules).orderBy(asc(knowledgeRules.ruleId)),
    db.select().from(knowledgeVisualAssets).orderBy(asc(knowledgeVisualAssets.assetId)),
    db.select().from(knowledgeConflicts).orderBy(asc(knowledgeConflicts.conflictKey))
  ]);

  if (sourcesRows.length === 0 || chunksRows.length === 0) return null;

  const sources: KnowledgeSourceInput[] = sourcesRows.map((r) => ({
    sourceId: r.sourceId,
    title: r.title,
    author: r.author,
    filename: r.filename,
    fileType: r.fileType as "pdf" | "image",
    sha256: r.sha256,
    sizeBytes: r.sizeBytes,
    pageCount: r.pageCount,
    marketContext: r.marketContext,
    summary: r.summary
  }));

  const chunks: KnowledgeChunkInput[] = chunksRows.map((r) => ({
    chunkKey: r.chunkKey,
    sourceId: r.sourceId,
    sectionTitle: r.sectionTitle,
    topicTags: r.topicTags,
    marketApplicability: r.marketApplicability,
    timeframes: r.timeframes,
    epistemicStatus: r.epistemicStatus,
    pdfPageIndex1: r.pdfPageIndex1,
    pdfPageIndex0: r.pdfPageIndex0,
    printedPage: r.printedPage,
    visualAssetRefs: r.visualAssetRefs,
    content: r.content,
    tokenCount: r.tokenCount,
    embeddingVector: r.embeddingVector,
    metadata: r.metadata
  }));

  const rules: KnowledgeRuleInput[] = rulesRows.map((r) => ({
    ruleId: r.ruleId,
    sourceId: r.sourceId,
    setupName: r.setupName,
    category: r.category,
    direction: r.direction as "LONG" | "SHORT" | "BOTH",
    conditions: r.conditions,
    trigger: r.trigger,
    entryLogic: r.entryLogic,
    stopLossLogic: r.stopLossLogic,
    targetLogic: r.targetLogic,
    noTradeConditions: r.noTradeConditions,
    unspecifiedFields: r.unspecifiedFields,
    epistemicStatus: r.epistemicStatus,
    sourcePageRefs: r.sourcePageRefs,
    visualAssetRefs: r.visualAssetRefs,
    marketApplicability: r.marketApplicability
  }));

  const visualAssets: KnowledgeVisualAssetInput[] = assetsRows.map((r) => ({
    assetId: r.assetId,
    sourceId: r.sourceId,
    pdfPageIndex1: r.pdfPageIndex1,
    pdfPageIndex0: r.pdfPageIndex0,
    printedPage: r.printedPage,
    assetType: r.assetType,
    relativePath: r.relativePath,
    width: r.width,
    height: r.height,
    sha256: r.sha256,
    caption: r.caption
  }));

  const conflicts: KnowledgeConflictInput[] = conflictsRows.map((r) => ({
    conflictKey: r.conflictKey,
    topic: r.topic,
    sourceAId: r.sourceAId,
    sourceAPageRef: r.sourceAPageRef,
    sourceAPosition: r.sourceAPosition,
    sourceBId: r.sourceBId,
    sourceBPageRef: r.sourceBPageRef,
    sourceBPosition: r.sourceBPosition,
    severity: r.severity as "minor" | "moderate" | "high",
    resolutionGuidance: r.resolutionGuidance
  }));

  return {
    schemaVersion: "trading-knowledge-v1",
    generatedAt: new Date().toISOString(),
    sources,
    chunks,
    rules,
    visualAssets,
    conflicts
  };
}

export async function listKnowledgeSourcesDb() {
  return db.select().from(knowledgeSources).orderBy(asc(knowledgeSources.sourceId));
}

export async function listKnowledgeRulesDb(sourceId?: string) {
  if (sourceId) {
    return db
      .select()
      .from(knowledgeRules)
      .where(eq(knowledgeRules.sourceId, sourceId))
      .orderBy(asc(knowledgeRules.ruleId));
  }
  return db.select().from(knowledgeRules).orderBy(asc(knowledgeRules.ruleId));
}

export async function listKnowledgeConflictsDb() {
  return db.select().from(knowledgeConflicts).orderBy(asc(knowledgeConflicts.conflictKey));
}
