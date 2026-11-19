import { BadRequestException, Body, Controller, Get, NotFoundException, Param, Post, Query, UseGuards } from "@nestjs/common";
import {
  AgentEvaluationService,
  ResearchPromotionGateService,
  TradingKnowledgeService,
  type KnowledgePack,
  type PromotionCandidateEvidence
} from "@signal-engine/core";
import {
  listAgentEvaluationRunsDb,
  listPromotionDecisionsDb,
  listResearchHypothesesDb,
  listResearchValidationRunsDb,
  loadKnowledgePackFromDb,
  persistAgentEvaluationRun,
  persistPromotionDecision,
  persistResearchValidationRun,
  upsertResearchHypothesis
} from "@signal-engine/database";
import { AdminGuard } from "./admin.guard.js";

async function loadKnowledgeSafe(): Promise<{ service: TradingKnowledgeService; pack: KnowledgePack | null }> {
  try {
    const pack = (await loadKnowledgePackFromDb()) as KnowledgePack | null;
    return { service: new TradingKnowledgeService(pack ?? null), pack: pack ?? null };
  } catch {
    return { service: new TradingKnowledgeService(null), pack: null };
  }
}

@Controller("research")
export class ResearchController {
  @Get("candidates")
  async listCandidates() {
    const [hypotheses, validations, decisions] = await Promise.all([
      listResearchHypothesesDb(),
      listResearchValidationRunsDb(undefined, 100),
      listPromotionDecisionsDb(100)
    ]);
    const latestValidationByCandidate = new Map<string, (typeof validations)[number]>();
    for (const row of validations) {
      if (!latestValidationByCandidate.has(row.hypothesisId)) {
        latestValidationByCandidate.set(row.hypothesisId, row);
      }
    }
    const latestDecisionByCandidate = new Map<string, (typeof decisions)[number]>();
    for (const row of decisions) {
      if (!latestDecisionByCandidate.has(row.candidateId)) {
        latestDecisionByCandidate.set(row.candidateId, row);
      }
    }
    const data = hypotheses.map((hypothesis) => ({
      candidateId: hypothesis.hypothesisId,
      candidateName: hypothesis.candidateName,
      strategyKey: hypothesis.strategyKey,
      researchFamily: hypothesis.researchFamily,
      implementationVersion: hypothesis.implementationVersion,
      sourceReferences: hypothesis.sourceReferences,
      sourcePageRefs: hypothesis.sourcePageRefs,
      specification: hypothesis.specification,
      latestValidation: latestValidationByCandidate.get(hypothesis.hypothesisId) ?? null,
      latestDecision: latestDecisionByCandidate.get(hypothesis.hypothesisId) ?? null
    }));
    return { data, total: data.length };
  }

  @Get("candidates/:candidateId")
  async getCandidate(@Param("candidateId") candidateId: string) {
    const [hypotheses, validations, decisions] = await Promise.all([
      listResearchHypothesesDb(),
      listResearchValidationRunsDb(candidateId, 20),
      listPromotionDecisionsDb(100)
    ]);
    const hypothesis = hypotheses.find((item) => item.hypothesisId === candidateId);
    if (!hypothesis) {
      throw new NotFoundException(`Research candidate ${candidateId} not found`);
    }
    const candidateDecisions = decisions.filter((item) => item.candidateId === candidateId);
    return {
      candidateId: hypothesis.hypothesisId,
      candidateName: hypothesis.candidateName,
      strategyKey: hypothesis.strategyKey,
      researchFamily: hypothesis.researchFamily,
      implementationVersion: hypothesis.implementationVersion,
      sourceReferences: hypothesis.sourceReferences,
      sourcePageRefs: hypothesis.sourcePageRefs,
      specification: hypothesis.specification,
      validations,
      decisions: candidateDecisions,
      latestValidation: validations[0] ?? null,
      latestDecision: candidateDecisions[0] ?? null
    };
  }

  @Get("hypotheses")
  async listHypotheses() {
    const data = await listResearchHypothesesDb();
    return { data, total: data.length };
  }

  @Post("hypotheses")
  @UseGuards(AdminGuard)
  async registerHypothesis(
    @Body()
    body: {
      hypothesisId?: unknown;
      candidateName?: unknown;
      strategyKey?: unknown;
      researchFamily?: unknown;
      sourceReferences?: unknown;
      sourcePageRefs?: unknown;
      specification?: unknown;
      implementationVersion?: unknown;
    }
  ) {
    if (
      typeof body.hypothesisId !== "string" ||
      typeof body.candidateName !== "string" ||
      typeof body.strategyKey !== "string" ||
      typeof body.researchFamily !== "string" ||
      typeof body.implementationVersion !== "string"
    ) {
      throw new BadRequestException("Invalid hypothesis specification payload");
    }
    return upsertResearchHypothesis({
      hypothesisId: body.hypothesisId,
      candidateName: body.candidateName,
      strategyKey: body.strategyKey,
      researchFamily: body.researchFamily,
      sourceReferences: Array.isArray(body.sourceReferences) ? body.sourceReferences.map(String) : [],
      sourcePageRefs: Array.isArray(body.sourcePageRefs) ? body.sourcePageRefs.map(String) : [],
      specification:
        body.specification && typeof body.specification === "object" && !Array.isArray(body.specification)
          ? (body.specification as Record<string, unknown>)
          : {},
      implementationVersion: body.implementationVersion
    });
  }

  @Get("validations")
  async listValidations(@Query("hypothesisId") hypothesisId?: string, @Query("limit") limit = "30") {
    const parsedLimit = Number(limit);
    if (!Number.isInteger(parsedLimit) || parsedLimit < 1 || parsedLimit > 100) {
      throw new BadRequestException("limit must be an integer from 1 to 100");
    }
    const data = await listResearchValidationRunsDb(hypothesisId, parsedLimit);
    return { data, total: data.length };
  }

  @Post("validations")
  @UseGuards(AdminGuard)
  async recordValidation(
    @Body()
    body: {
      hypothesisId?: unknown;
      datasetVersion?: unknown;
      costModelVersion?: unknown;
      overallMetrics?: unknown;
      oosMetrics?: unknown;
      walkForwardResults?: unknown;
      costSensitivity?: unknown;
      parameterSensitivity?: unknown;
      baselineComparisons?: unknown;
      failureReasons?: unknown;
    }
  ) {
    if (
      typeof body.hypothesisId !== "string" ||
      typeof body.datasetVersion !== "string" ||
      typeof body.costModelVersion !== "string"
    ) {
      throw new BadRequestException("hypothesisId, datasetVersion, and costModelVersion are required");
    }
    return persistResearchValidationRun({
      hypothesisId: body.hypothesisId,
      datasetVersion: body.datasetVersion,
      costModelVersion: body.costModelVersion,
      overallMetrics: (body.overallMetrics as Record<string, unknown>) ?? {},
      oosMetrics: (body.oosMetrics as Record<string, unknown>) ?? {},
      walkForwardResults: Array.isArray(body.walkForwardResults) ? body.walkForwardResults : [],
      costSensitivity: (body.costSensitivity as Record<string, unknown>) ?? {},
      parameterSensitivity: (body.parameterSensitivity as Record<string, unknown>) ?? {},
      baselineComparisons: (body.baselineComparisons as Record<string, unknown>) ?? {},
      failureReasons: Array.isArray(body.failureReasons) ? body.failureReasons.map(String) : []
    });
  }

  @Get("agent-evals")
  async listAgentEvaluations(@Query("limit") limit = "20") {
    const parsedLimit = Number(limit);
    if (!Number.isInteger(parsedLimit) || parsedLimit < 1 || parsedLimit > 100) {
      throw new BadRequestException("limit must be an integer from 1 to 100");
    }
    const data = await listAgentEvaluationRunsDb(parsedLimit);
    return { data, total: data.length };
  }

  @Post("agent-evals/run")
  @UseGuards(AdminGuard)
  async runAgentEvaluation(@Body() body: { topK?: unknown }) {
    const topK = body.topK === undefined ? 5 : Number(body.topK);
    if (!Number.isInteger(topK) || topK < 1 || topK > 20) {
      throw new BadRequestException("topK must be an integer from 1 to 20");
    }
    const { service, pack } = await loadKnowledgeSafe();
    const result = AgentEvaluationService.evaluate(service, pack, topK);
    const saved = await persistAgentEvaluationRun({
      datasetVersion: result.datasetVersion,
      topK: result.topK,
      totalCases: result.totalCases,
      passedCases: result.passedCases,
      failedCases: result.failedCases,
      metrics: result.metrics as unknown as Record<string, unknown>,
      caseResults: result.caseResults
    });
    return { ...result, id: saved?.id ?? null };
  }

  @Get("promotion/decisions")
  async listPromotionDecisions(@Query("limit") limit = "50") {
    const parsedLimit = Number(limit);
    if (!Number.isInteger(parsedLimit) || parsedLimit < 1 || parsedLimit > 100) {
      throw new BadRequestException("limit must be an integer from 1 to 100");
    }
    const data = await listPromotionDecisionsDb(parsedLimit);
    return { data, total: data.length };
  }

  @Get("promotion/rankings")
  async getRankings() {
    const rows = await listPromotionDecisionsDb(100);
    const latestByCandidate = new Map<string, (typeof rows)[number]>();
    for (const row of rows) {
      if (!latestByCandidate.has(row.candidateId)) {
        latestByCandidate.set(row.candidateId, row);
      }
    }
    const tierOrder = (state: string) => (state === "RESEARCH_PASS" ? 0 : state === "INSUFFICIENT_SAMPLE" ? 1 : 2);
    const ranked = [...latestByCandidate.values()]
      .sort((a, b) => {
        const diff = tierOrder(a.promotionState) - tierOrder(b.promotionState);
        if (diff !== 0) return diff;
        return Number(b.compositeScore) - Number(a.compositeScore);
      })
      .map((item, idx) => ({ rank: idx + 1, ...item }));
    return { data: ranked, total: ranked.length };
  }

  @Post("promotion/evaluate")
  @UseGuards(AdminGuard)
  async evaluatePromotion(@Body() body: Partial<PromotionCandidateEvidence>) {
    if (
      typeof body.candidateId !== "string" ||
      typeof body.candidateName !== "string" ||
      typeof body.strategyKey !== "string" ||
      typeof body.datasetVersion !== "string" ||
      typeof body.costModelVersion !== "string"
    ) {
      throw new BadRequestException("Missing required promotion evidence fields");
    }
    const report = ResearchPromotionGateService.evaluate(body as PromotionCandidateEvidence);
    const saved = await persistPromotionDecision({
      candidateId: report.candidateId,
      strategyKey: report.strategyKey,
      promotionState: report.promotionState,
      decision: report.decision,
      compositeScore: report.compositeScore.toFixed(2),
      datasetVersion: report.datasetVersion,
      costModelVersion: report.costModelVersion,
      candidateVersion: report.candidateVersion,
      thresholds: report.thresholds as unknown as Record<string, unknown>,
      checks: report.checks,
      failedChecks: report.failedChecks,
      missingEvidence: report.missingEvidence,
      dimensions: report.dimensions as unknown as Record<string, unknown>,
      explanation: report.explanation,
      reviewerStatus: report.reviewerStatus
    });
    return { ...report, id: saved?.id ?? null };
  }
}
