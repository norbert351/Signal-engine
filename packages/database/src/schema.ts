import {
  pgTable,
  uuid,
  varchar,
  text,
  timestamp,
  boolean,
  integer,
  numeric,
  jsonb,
  uniqueIndex,
  index,
  bigint
} from "drizzle-orm/pg-core";

const createdAt = () => timestamp("created_at", { withTimezone: true }).notNull().defaultNow();

export const schemaMigrations = pgTable("schema_migrations", {
  name: varchar("name", { length: 160 }).primaryKey(),
  appliedAt: timestamp("applied_at", { withTimezone: true }).notNull().defaultNow()
});

export const instruments = pgTable(
  "instruments",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    provider: varchar("provider", { length: 32 }).notNull(),
    market: varchar("market", { length: 16 }).notNull(),
    symbol: varchar("symbol", { length: 32 }).notNull(),
    baseAsset: varchar("base_asset", { length: 16 }),
    quoteAsset: varchar("quote_asset", { length: 16 }),
    enabled: boolean("enabled").notNull().default(false),
    pricePrecision: integer("price_precision").notNull().default(2),
    quantityPrecision: integer("quantity_precision").notNull().default(0),
    available: boolean("available").notNull().default(true),
    verifiedAt: timestamp("verified_at", { withTimezone: true }),
    metadata: jsonb("metadata").$type<Record<string, unknown>>().notNull().default({}),
    createdAt: createdAt(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow()
  },
  (t) => [uniqueIndex("instrument_provider_symbol_uq").on(t.provider, t.symbol)]
);

export const candles = pgTable(
  "market_candles",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    instrumentId: uuid("instrument_id").notNull().references(() => instruments.id),
    timeframe: varchar("timeframe", { length: 8 }).notNull(),
    openTime: timestamp("open_time", { withTimezone: true }).notNull(),
    closeTime: timestamp("close_time", { withTimezone: true }).notNull(),
    open: numeric("open", { precision: 28, scale: 12 }).notNull(),
    high: numeric("high", { precision: 28, scale: 12 }).notNull(),
    low: numeric("low", { precision: 28, scale: 12 }).notNull(),
    close: numeric("close", { precision: 28, scale: 12 }).notNull(),
    volume: numeric("volume", { precision: 36, scale: 12 }),
    isComplete: boolean("is_complete").notNull().default(false),
    source: varchar("source", { length: 32 }).notNull(),
    ingestedAt: timestamp("ingested_at", { withTimezone: true }).notNull().defaultNow()
  },
  (t) => [
    uniqueIndex("candle_instrument_tf_open_uq").on(t.instrumentId, t.timeframe, t.openTime),
    index("candle_lookup_idx").on(t.instrumentId, t.timeframe, t.openTime),
    index("candle_close_lookup_idx").on(t.instrumentId, t.timeframe, t.closeTime)
  ]
);

export const strategyConfigs = pgTable(
  "strategy_configs",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    key: varchar("key", { length: 64 }).notNull(),
    version: integer("version").notNull(),
    name: varchar("name", { length: 120 }).notNull(),
    description: text("description"),
    enabled: boolean("enabled").notNull().default(false),
    approved: boolean("approved").notNull().default(false),
    approvalNote: text("approval_note"),
    parameters: jsonb("parameters").$type<Record<string, unknown>>().notNull(),
    riskConfig: jsonb("risk_config").$type<Record<string, unknown>>().notNull(),
    parameterHash: varchar("parameter_hash", { length: 64 }),
    createdAt: createdAt(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow()
  },
  (t) => [uniqueIndex("strategy_key_version_uq").on(t.key, t.version)]
);

export const signals = pgTable(
  "signal_records",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    dedupeKey: varchar("dedupe_key", { length: 180 }).notNull().unique(),
    instrumentId: uuid("instrument_id").notNull().references(() => instruments.id),
    strategyConfigId: uuid("strategy_config_id").notNull().references(() => strategyConfigs.id),
    market: varchar("market", { length: 16 }).notNull(),
    symbol: varchar("symbol", { length: 32 }).notNull(),
    direction: varchar("direction", { length: 8 }).notNull(),
    entryType: varchar("entry_type", { length: 16 }).notNull(),
    entryMin: numeric("entry_min", { precision: 28, scale: 12 }).notNull(),
    entryMax: numeric("entry_max", { precision: 28, scale: 12 }).notNull(),
    stopLoss: numeric("stop_loss", { precision: 28, scale: 12 }).notNull(),
    targets: jsonb("targets").$type<Array<{ price: string; rewardRisk: string; allocationPct?: number }>>().notNull(),
    rewardRisk: numeric("reward_risk", { precision: 12, scale: 4 }).notNull(),
    timeframe: varchar("timeframe", { length: 8 }).notNull(),
    tradingStyle: varchar("trading_style", { length: 16 }),
    confirmationTimeframe: varchar("confirmation_timeframe", { length: 8 }),
    strategyKey: varchar("strategy_key", { length: 64 }),
    strategyVersion: integer("strategy_version"),
    qualityScore: numeric("quality_score", { precision: 6, scale: 2 }),
    qualityFactors: jsonb("quality_factors").$type<Record<string, unknown>>().notNull().default({}),
    scoreFormulaVersion: varchar("score_formula_version", { length: 32 }),
    invalidationConditions: jsonb("invalidation_conditions").$type<string[]>().notNull().default([]),
    rationale: jsonb("rationale").$type<string[]>().notNull(),
    status: varchar("status", { length: 20 }).notNull().default("PENDING"),
    publishedAt: timestamp("published_at", { withTimezone: true }).notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    invalidatedAt: timestamp("invalidated_at", { withTimezone: true }),
    createdAt: createdAt()
  },
  (t) => [
    index("signal_symbol_published_idx").on(t.symbol, t.publishedAt),
    index("signal_status_expiry_idx").on(t.status, t.expiresAt),
    index("signal_instrument_published_idx").on(t.instrumentId, t.publishedAt),
    index("signal_strategy_idx").on(t.strategyKey, t.strategyVersion, t.publishedAt)
  ]
);

export const signalEvents = pgTable(
  "signal_events",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    signalId: uuid("signal_id").notNull().references(() => signals.id),
    eventType: varchar("event_type", { length: 32 }).notNull(),
    eventKey: varchar("event_key", { length: 220 }),
    payload: jsonb("payload").$type<Record<string, unknown>>().notNull().default({}),
    occurredAt: timestamp("occurred_at", { withTimezone: true }).notNull().defaultNow()
  },
  (t) => [index("signal_event_signal_idx").on(t.signalId, t.occurredAt), uniqueIndex("signal_event_key_uq").on(t.eventKey)]
);

export const backtestRuns = pgTable("backtest_runs", {
  id: uuid("id").defaultRandom().primaryKey(),
  strategyKey: varchar("strategy_key", { length: 64 }).notNull(),
  strategyVersion: integer("strategy_version").notNull(),
  instrumentId: uuid("instrument_id").references(() => instruments.id),
  timeframe: varchar("timeframe", { length: 8 }).notNull(),
  dataset: jsonb("dataset").$type<Record<string, unknown>>().notNull(),
  assumptions: jsonb("assumptions").$type<Record<string, unknown>>().notNull(),
  parameters: jsonb("parameters").$type<Record<string, unknown>>(),
  metrics: jsonb("metrics").$type<Record<string, unknown>>(),
  status: varchar("status", { length: 20 }).notNull().default("queued"),
  startedAt: timestamp("started_at", { withTimezone: true }),
  completedAt: timestamp("completed_at", { withTimezone: true }),
  createdAt: createdAt()
});

export const notificationOutbox = pgTable(
  "notification_deliveries",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    signalId: uuid("signal_id").references(() => signals.id),
    channel: varchar("channel", { length: 20 }).notNull().default("telegram"),
    destination: varchar("destination", { length: 128 }).notNull(),
    eventType: varchar("event_type", { length: 32 }).notNull().default("signal"),
    eventKey: varchar("event_key", { length: 240 }),
    message: text("message"),
    status: varchar("status", { length: 20 }).notNull().default("pending"),
    attempts: integer("attempts").notNull().default(0),
    nextAttemptAt: timestamp("next_attempt_at", { withTimezone: true }).notNull().defaultNow(),
    lastAttemptAt: timestamp("last_attempt_at", { withTimezone: true }),
    deliveredAt: timestamp("delivered_at", { withTimezone: true }),
    providerMessageId: varchar("provider_message_id", { length: 128 }),
    replyToMessageId: varchar("reply_to_message_id", { length: 128 }),
    deadLetteredAt: timestamp("dead_lettered_at", { withTimezone: true }),
    metadata: jsonb("metadata").$type<Record<string, unknown>>().notNull().default({}),
    lastError: text("last_error"),
    createdAt: createdAt()
  },
  (t) => [
    uniqueIndex("notification_event_key_uq").on(t.eventKey),
    index("notification_pending_idx").on(t.status, t.nextAttemptAt)
  ]
);

export const systemHealth = pgTable("system_health", {
  id: uuid("id").defaultRandom().primaryKey(),
  component: varchar("component", { length: 64 }).notNull().unique(),
  status: varchar("status", { length: 16 }).notNull(),
  details: jsonb("details").$type<Record<string, unknown>>().notNull().default({}),
  checkedAt: timestamp("checked_at", { withTimezone: true }).notNull().defaultNow()
});

export const systemAlerts = pgTable("system_alerts", {
  id: uuid("id").defaultRandom().primaryKey(),
  component: varchar("component", { length: 64 }).notNull(),
  severity: varchar("severity", { length: 16 }).notNull().default("warning"),
  dedupeKey: varchar("dedupe_key", { length: 180 }).notNull().unique(),
  message: text("message").notNull(),
  count: integer("count").notNull().default(1),
  firstSeenAt: timestamp("first_seen_at", { withTimezone: true }).notNull().defaultNow(),
  lastSeenAt: timestamp("last_seen_at", { withTimezone: true }).notNull().defaultNow(),
  lastSentAt: timestamp("last_sent_at", { withTimezone: true }),
  resolvedAt: timestamp("resolved_at", { withTimezone: true })
});

export const paperTrades = pgTable(
  "paper_trade_records",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    signalId: uuid("signal_id").notNull().references(() => signals.id).unique(),
    status: varchar("status", { length: 16 }).notNull().default("OPEN"),
    direction: varchar("direction", { length: 8 }).notNull(),
    targetIndex: integer("target_index").notNull().default(0),
    remainingPct: numeric("remaining_pct", { precision: 8, scale: 4 }).notNull().default("100"),
    realizedReturn: numeric("realized_return", { precision: 16, scale: 8 }).notNull().default("0"),
    entryPrice: numeric("entry_price", { precision: 28, scale: 12 }).notNull(),
    entryTime: timestamp("entry_time", { withTimezone: true }).notNull(),
    exitPrice: numeric("exit_price", { precision: 28, scale: 12 }),
    exitTime: timestamp("exit_time", { withTimezone: true }),
    outcome: varchar("outcome", { length: 16 }),
    netReturn: numeric("net_return", { precision: 16, scale: 8 }),
    processedThrough: timestamp("processed_through", { withTimezone: true }),
    costBps: numeric("cost_bps", { precision: 10, scale: 4 }).notNull().default("0"),
    fundingBpsPer8h: numeric("funding_bps_per_8h", { precision: 10, scale: 4 }).notNull().default("0"),
    closedReason: varchar("closed_reason", { length: 24 }),
    initialStop: numeric("initial_stop", { precision: 28, scale: 12 }),
    initialTargets: jsonb("initial_targets").$type<Array<{ price: string; allocationPct?: number }>>(),
    createdAt: createdAt()
  },
  (t) => [index("paper_trade_status_idx").on(t.status, t.entryTime)]
);

export const backfillProgress = pgTable(
  "backfill_progress",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    provider: varchar("provider", { length: 32 }).notNull(),
    symbol: varchar("symbol", { length: 32 }).notNull(),
    timeframe: varchar("timeframe", { length: 8 }).notNull(),
    startTime: timestamp("start_time", { withTimezone: true }).notNull(),
    endTime: timestamp("end_time", { withTimezone: true }).notNull(),
    cursorTime: timestamp("cursor_time", { withTimezone: true }).notNull(),
    status: varchar("status", { length: 20 }).notNull().default("pending"),
    candlesSeen: bigint("candles_seen", { mode: "number" }).notNull().default(0),
    candlesWritten: bigint("candles_written", { mode: "number" }).notNull().default(0),
    lastError: text("last_error"),
    createdAt: createdAt(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow()
  },
  (t) => [
    uniqueIndex("backfill_progress_uq").on(t.provider, t.symbol, t.timeframe, t.startTime, t.endTime),
    index("backfill_progress_status_idx").on(t.status, t.updatedAt)
  ]
);

// ============================================================================
// AI, NEWS, GLOBAL EVENTS & EVENT TRADING TABLES (MIGRATION 0011)
// ============================================================================

export const newsSources = pgTable("news_sources", {
  id: uuid("id").defaultRandom().primaryKey(),
  key: varchar("key", { length: 64 }).notNull().unique(),
  name: varchar("name", { length: 120 }).notNull(),
  sourceType: varchar("source_type", { length: 32 }).notNull(),
  url: text("url"),
  credibilityTier: varchar("credibility_tier", { length: 32 }).notNull().default("tier2_financial"),
  credibilityScore: numeric("credibility_score", { precision: 5, scale: 2 }).notNull().default("75.00"),
  enabled: boolean("enabled").notNull().default(true),
  requiresCredentials: boolean("requires_credentials").notNull().default(false),
  credentialEnvVar: varchar("credential_env_var", { length: 64 }),
  providerStatus: varchar("provider_status", { length: 32 }).notNull().default("ready"),
  metadata: jsonb("metadata").$type<Record<string, unknown>>().notNull().default({}),
  createdAt: createdAt(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow()
});

export const newsArticles = pgTable(
  "news_articles",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    sourceId: uuid("source_id").notNull().references(() => newsSources.id),
    externalId: varchar("external_id", { length: 180 }),
    url: text("url").notNull(),
    title: text("title").notNull(),
    summary: text("summary"),
    contentSnippet: text("content_snippet"),
    author: varchar("author", { length: 120 }),
    publishedAt: timestamp("published_at", { withTimezone: true }).notNull(),
    collectedAt: timestamp("collected_at", { withTimezone: true }).notNull().defaultNow(),
    normalizedAt: timestamp("normalized_at", { withTimezone: true }).notNull().defaultNow(),
    contentHash: varchar("content_hash", { length: 64 }).notNull().unique(),
    titleFingerprint: varchar("title_fingerprint", { length: 64 }).notNull(),
    duplicateOfId: uuid("duplicate_of_id"),
    category: varchar("category", { length: 64 }).notNull(),
    subcategory: varchar("subcategory", { length: 64 }),
    credibilityScore: numeric("credibility_score", { precision: 5, scale: 2 }).notNull().default("70.00"),
    relevanceScore: numeric("relevance_score", { precision: 5, scale: 2 }).notNull().default("50.00"),
    importance: varchar("importance", { length: 16 }).notNull().default("medium"),
    directionBias: varchar("direction_bias", { length: 16 }).notNull().default("neutral"),
    status: varchar("status", { length: 24 }).notNull().default("normalized"),
    rawMetadata: jsonb("raw_metadata").$type<Record<string, unknown>>().notNull().default({}),
    createdAt: createdAt()
  },
  (t) => [
    index("news_articles_published_idx").on(t.publishedAt),
    index("news_articles_fingerprint_idx").on(t.titleFingerprint, t.publishedAt),
    index("news_articles_category_idx").on(t.category, t.importance, t.publishedAt)
  ]
);

export const newsArticleUpdates = pgTable(
  "news_article_updates",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    articleId: uuid("article_id").notNull().references(() => newsArticles.id),
    updateType: varchar("update_type", { length: 32 }).notNull(),
    summary: text("summary").notNull(),
    previousHash: varchar("previous_hash", { length: 64 }),
    newHash: varchar("new_hash", { length: 64 }),
    detectedAt: timestamp("detected_at", { withTimezone: true }).notNull().defaultNow()
  },
  (t) => [index("news_article_updates_article_idx").on(t.articleId, t.detectedAt)]
);

export const newsEntities = pgTable(
  "news_entities",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    entityType: varchar("entity_type", { length: 32 }).notNull(),
    canonicalName: varchar("canonical_name", { length: 120 }).notNull(),
    code: varchar("code", { length: 32 }).notNull(),
    metadata: jsonb("metadata").$type<Record<string, unknown>>().notNull().default({}),
    createdAt: createdAt()
  },
  (t) => [uniqueIndex("news_entity_type_code_uq").on(t.entityType, t.code)]
);

export const newsArticleEntities = pgTable(
  "news_article_entities",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    articleId: uuid("article_id").notNull().references(() => newsArticles.id),
    entityId: uuid("entity_id").notNull().references(() => newsEntities.id),
    role: varchar("role", { length: 32 }).notNull().default("mentioned"),
    confidence: numeric("confidence", { precision: 5, scale: 2 }).notNull().default("80.00"),
    createdAt: createdAt()
  },
  (t) => [uniqueIndex("news_article_entity_uq").on(t.articleId, t.entityId)]
);

export const newsEvents = pgTable(
  "news_events",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    dedupeKey: varchar("dedupe_key", { length: 180 }).notNull().unique(),
    primaryArticleId: uuid("primary_article_id").references(() => newsArticles.id),
    category: varchar("category", { length: 64 }).notNull(),
    headline: text("headline").notNull(),
    summary: text("summary"),
    structuredFacts: jsonb("structured_facts").$type<Array<Record<string, unknown>>>().notNull().default([]),
    importance: varchar("importance", { length: 16 }).notNull().default("medium"),
    directionBias: varchar("direction_bias", { length: 16 }).notNull().default("neutral"),
    sourceCredibility: numeric("source_credibility", { precision: 5, scale: 2 }).notNull().default("75.00"),
    corroborationCount: integer("corroboration_count").notNull().default(1),
    conflictingReports: boolean("conflicting_reports").notNull().default(false),
    status: varchar("status", { length: 24 }).notNull().default("active"),
    firstReportedAt: timestamp("first_reported_at", { withTimezone: true }).notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow()
  },
  (t) => [
    index("news_events_reported_idx").on(t.firstReportedAt),
    index("news_events_category_idx").on(t.category, t.importance, t.firstReportedAt)
  ]
);

export const newsEventAssets = pgTable(
  "news_event_assets",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    newsEventId: uuid("news_event_id").notNull().references(() => newsEvents.id),
    symbol: varchar("symbol", { length: 32 }).notNull(),
    market: varchar("market", { length: 16 }).notNull(),
    relationshipType: varchar("relationship_type", { length: 32 }).notNull().default("direct"),
    directionHypothesis: varchar("direction_hypothesis", { length: 16 }).notNull().default("uncertain"),
    relevanceScore: numeric("relevance_score", { precision: 5, scale: 2 }).notNull().default("70.00"),
    createdAt: createdAt()
  },
  (t) => [
    uniqueIndex("news_event_asset_uq").on(t.newsEventId, t.symbol),
    index("news_event_assets_symbol_idx").on(t.symbol, t.createdAt)
  ]
);

export const aiProviders = pgTable("ai_providers", {
  id: uuid("id").defaultRandom().primaryKey(),
  key: varchar("key", { length: 32 }).notNull().unique(),
  name: varchar("name", { length: 80 }).notNull(),
  enabled: boolean("enabled").notNull().default(true),
  requiresCredentials: boolean("requires_credentials").notNull().default(true),
  credentialEnvVar: varchar("credential_env_var", { length: 64 }),
  healthStatus: varchar("health_status", { length: 24 }).notNull().default("awaiting_credentials"),
  lastCheckedAt: timestamp("last_checked_at", { withTimezone: true }),
  metadata: jsonb("metadata").$type<Record<string, unknown>>().notNull().default({}),
  createdAt: createdAt()
});

export const aiModelConfigs = pgTable(
  "ai_model_configs",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    providerKey: varchar("provider_key", { length: 32 }).notNull().references(() => aiProviders.key),
    taskLayer: varchar("task_layer", { length: 32 }).notNull(),
    modelName: varchar("model_name", { length: 80 }).notNull(),
    maxTokens: integer("max_tokens").notNull().default(1024),
    timeoutMs: integer("timeout_ms").notNull().default(15000),
    temperature: numeric("temperature", { precision: 4, scale: 2 }).notNull().default("0.00"),
    costPer1kInputUsd: numeric("cost_per_1k_input_usd", { precision: 10, scale: 6 }).notNull().default("0"),
    costPer1kOutputUsd: numeric("cost_per_1k_output_usd", { precision: 10, scale: 6 }).notNull().default("0"),
    enabled: boolean("enabled").notNull().default(true),
    createdAt: createdAt()
  },
  (t) => [uniqueIndex("ai_model_provider_layer_uq").on(t.providerKey, t.taskLayer, t.modelName)]
);

export const aiPromptVersions = pgTable(
  "ai_prompt_versions",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    taskKey: varchar("task_key", { length: 64 }).notNull(),
    version: integer("version").notNull(),
    systemPromptHash: varchar("system_prompt_hash", { length: 64 }).notNull(),
    schemaVersion: varchar("schema_version", { length: 32 }).notNull(),
    description: text("description"),
    createdAt: createdAt()
  },
  (t) => [uniqueIndex("ai_prompt_task_version_uq").on(t.taskKey, t.version)]
);

export const aiModelRuns = pgTable(
  "ai_model_runs",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    providerKey: varchar("provider_key", { length: 32 }).notNull(),
    modelName: varchar("model_name", { length: 80 }).notNull(),
    taskLayer: varchar("task_layer", { length: 32 }).notNull(),
    taskKey: varchar("task_key", { length: 64 }).notNull(),
    promptVersion: varchar("prompt_version", { length: 32 }).notNull(),
    inputSnapshot: jsonb("input_snapshot").$type<Record<string, unknown>>().notNull().default({}),
    outputPayload: jsonb("output_payload").$type<Record<string, unknown>>().notNull().default({}),
    validationStatus: varchar("validation_status", { length: 24 }).notNull().default("pending"),
    validationErrors: jsonb("validation_errors").$type<string[]>().notNull().default([]),
    durationMs: integer("duration_ms").notNull().default(0),
    inputTokens: integer("input_tokens"),
    outputTokens: integer("output_tokens"),
    estimatedCostUsd: numeric("estimated_cost_usd", { precision: 12, scale: 6 }),
    errorMessage: text("error_message"),
    createdAt: createdAt()
  },
  (t) => [
    index("ai_model_runs_created_idx").on(t.createdAt),
    index("ai_model_runs_task_idx").on(t.taskKey, t.validationStatus, t.createdAt)
  ]
);

export const aiValidationResults = pgTable("ai_validation_results", {
  id: uuid("id").defaultRandom().primaryKey(),
  aiRunId: uuid("ai_run_id").notNull().references(() => aiModelRuns.id),
  valid: boolean("valid").notNull(),
  checksPassed: jsonb("checks_passed").$type<string[]>().notNull().default([]),
  checksFailed: jsonb("checks_failed").$type<string[]>().notNull().default([]),
  downgraded: boolean("downgraded").notNull().default(false),
  notes: text("notes"),
  createdAt: createdAt()
});

export const aiUsageRecords = pgTable(
  "ai_usage_records",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    providerKey: varchar("provider_key", { length: 32 }).notNull(),
    modelName: varchar("model_name", { length: 80 }).notNull(),
    windowDate: varchar("window_date", { length: 10 }).notNull(),
    requestsCount: integer("requests_count").notNull().default(0),
    inputTokens: bigint("input_tokens", { mode: "number" }).notNull().default(0),
    outputTokens: bigint("output_tokens", { mode: "number" }).notNull().default(0),
    estimatedCostUsd: numeric("estimated_cost_usd", { precision: 12, scale: 6 }).notNull().default("0"),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow()
  },
  (t) => [uniqueIndex("ai_usage_provider_model_date_uq").on(t.providerKey, t.modelName, t.windowDate)]
);

export const newsAiAnalyses = pgTable(
  "news_ai_analyses",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    articleId: uuid("article_id").references(() => newsArticles.id),
    newsEventId: uuid("news_event_id").references(() => newsEvents.id),
    aiRunId: uuid("ai_run_id").references(() => aiModelRuns.id),
    layer: varchar("layer", { length: 32 }).notNull(),
    structuredFacts: jsonb("structured_facts").$type<Array<Record<string, unknown>>>().notNull().default([]),
    interpretations: jsonb("interpretations").$type<Array<Record<string, unknown>>>().notNull().default([]),
    scenarios: jsonb("scenarios").$type<Array<Record<string, unknown>>>().notNull().default([]),
    affectedAssets: jsonb("affected_assets").$type<Array<Record<string, unknown>>>().notNull().default([]),
    validationStatus: varchar("validation_status", { length: 24 }).notNull().default("validated"),
    validationErrors: jsonb("validation_errors").$type<string[]>().notNull().default([]),
    createdAt: createdAt()
  },
  (t) => [index("news_ai_analyses_event_idx").on(t.newsEventId, t.createdAt)]
);

export const eventSources = pgTable("event_sources", {
  id: uuid("id").defaultRandom().primaryKey(),
  key: varchar("key", { length: 64 }).notNull().unique(),
  name: varchar("name", { length: 120 }).notNull(),
  sourceType: varchar("source_type", { length: 32 }).notNull(),
  credibilityScore: numeric("credibility_score", { precision: 5, scale: 2 }).notNull().default("85.00"),
  enabled: boolean("enabled").notNull().default(true),
  requiresCredentials: boolean("requires_credentials").notNull().default(false),
  credentialEnvVar: varchar("credential_env_var", { length: 64 }),
  providerStatus: varchar("provider_status", { length: 32 }).notNull().default("ready"),
  metadata: jsonb("metadata").$type<Record<string, unknown>>().notNull().default({}),
  createdAt: createdAt()
});

export const economicEvents = pgTable(
  "economic_events",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    dedupeKey: varchar("dedupe_key", { length: 180 }).notNull().unique(),
    sourceId: uuid("source_id").references(() => eventSources.id),
    eventType: varchar("event_type", { length: 32 }).notNull().default("scheduled_economic"),
    category: varchar("category", { length: 64 }).notNull(),
    eventName: varchar("event_name", { length: 180 }).notNull(),
    country: varchar("country", { length: 16 }).notNull().default("US"),
    currency: varchar("currency", { length: 16 }).notNull().default("USD"),
    scheduledAt: timestamp("scheduled_at", { withTimezone: true }),
    publishedAt: timestamp("published_at", { withTimezone: true }),
    collectedAt: timestamp("collected_at", { withTimezone: true }).notNull().defaultNow(),
    timezone: varchar("timezone", { length: 32 }).notNull().default("UTC"),
    previousValue: numeric("previous_value", { precision: 24, scale: 8 }),
    revisedPreviousValue: numeric("revised_previous_value", { precision: 24, scale: 8 }),
    consensusValue: numeric("consensus_value", { precision: 24, scale: 8 }),
    actualValue: numeric("actual_value", { precision: 24, scale: 8 }),
    unit: varchar("unit", { length: 24 }),
    importance: varchar("importance", { length: 16 }).notNull().default("high"),
    status: varchar("status", { length: 24 }).notNull().default("scheduled"),
    isScheduled: boolean("is_scheduled").notNull().default(true),
    verifiedEvidence: jsonb("verified_evidence").$type<Array<Record<string, unknown>>>().notNull().default([]),
    metadata: jsonb("metadata").$type<Record<string, unknown>>().notNull().default({}),
    createdAt: createdAt(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow()
  },
  (t) => [
    index("economic_events_scheduled_idx").on(t.scheduledAt, t.importance),
    index("economic_events_category_status_idx").on(t.category, t.status, t.scheduledAt)
  ]
);

export const eventExpectations = pgTable(
  "event_expectations",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    eventId: uuid("event_id").notNull().references(() => economicEvents.id),
    consensusValue: numeric("consensus_value", { precision: 24, scale: 8 }),
    forecastLow: numeric("forecast_low", { precision: 24, scale: 8 }),
    forecastHigh: numeric("forecast_high", { precision: 24, scale: 8 }),
    unit: varchar("unit", { length: 24 }),
    source: varchar("source", { length: 80 }).notNull(),
    recordedAt: timestamp("recorded_at", { withTimezone: true }).notNull().defaultNow()
  },
  (t) => [index("event_expectations_event_idx").on(t.eventId, t.recordedAt)]
);

export const eventActualResults = pgTable(
  "event_actual_results",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    eventId: uuid("event_id").notNull().references(() => economicEvents.id),
    actualValue: numeric("actual_value", { precision: 24, scale: 8 }).notNull(),
    previousValue: numeric("previous_value", { precision: 24, scale: 8 }),
    revisedPreviousValue: numeric("revised_previous_value", { precision: 24, scale: 8 }),
    surpriseValue: numeric("surprise_value", { precision: 24, scale: 8 }),
    surprisePct: numeric("surprise_pct", { precision: 12, scale: 4 }),
    releaseTimestamp: timestamp("release_timestamp", { withTimezone: true }).notNull(),
    source: varchar("source", { length: 80 }).notNull(),
    recordedAt: timestamp("recorded_at", { withTimezone: true }).notNull().defaultNow()
  },
  (t) => [index("event_actual_results_event_idx").on(t.eventId, t.releaseTimestamp)]
);

export const eventAssetMappings = pgTable(
  "event_asset_mappings",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    eventCategory: varchar("event_category", { length: 64 }).notNull(),
    eventPattern: varchar("event_pattern", { length: 120 }).notNull(),
    symbol: varchar("symbol", { length: 32 }).notNull(),
    market: varchar("market", { length: 16 }).notNull(),
    sensitivity: varchar("sensitivity", { length: 16 }).notNull().default("high"),
    relationshipType: varchar("relationship_type", { length: 32 }).notNull().default("macro_driver"),
    notes: text("notes"),
    enabled: boolean("enabled").notNull().default(true),
    createdAt: createdAt()
  },
  (t) => [
    uniqueIndex("event_asset_mapping_uq").on(t.eventCategory, t.eventPattern, t.symbol),
    index("event_asset_mappings_category_idx").on(t.eventCategory, t.symbol)
  ]
);

export const eventUpdates = pgTable("event_updates", {
  id: uuid("id").defaultRandom().primaryKey(),
  eventId: uuid("event_id").notNull().references(() => economicEvents.id),
  fieldChanged: varchar("field_changed", { length: 64 }).notNull(),
  oldValue: text("old_value"),
  newValue: text("new_value"),
  source: varchar("source", { length: 80 }).notNull(),
  occurredAt: timestamp("occurred_at", { withTimezone: true }).notNull().defaultNow()
});

export const eventLifecycleRecords = pgTable(
  "event_lifecycle_records",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    eventId: uuid("event_id").notNull().references(() => economicEvents.id),
    fromStatus: varchar("from_status", { length: 24 }),
    toStatus: varchar("to_status", { length: 24 }).notNull(),
    reason: text("reason"),
    payload: jsonb("payload").$type<Record<string, unknown>>().notNull().default({}),
    occurredAt: timestamp("occurred_at", { withTimezone: true }).notNull().defaultNow()
  },
  (t) => [index("event_lifecycle_event_idx").on(t.eventId, t.occurredAt)]
);

export const eventStrategyConfigs = pgTable(
  "event_strategy_configs",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    key: varchar("key", { length: 64 }).notNull(),
    version: integer("version").notNull(),
    name: varchar("name", { length: 120 }).notNull(),
    strategyType: varchar("strategy_type", { length: 32 }).notNull(),
    description: text("description"),
    enabled: boolean("enabled").notNull().default(false),
    approved: boolean("approved").notNull().default(false),
    approvalNote: text("approval_note"),
    parameters: jsonb("parameters").$type<Record<string, unknown>>().notNull().default({}),
    riskConfig: jsonb("risk_config").$type<Record<string, unknown>>().notNull().default({}),
    parameterHash: varchar("parameter_hash", { length: 64 }).notNull(),
    createdAt: createdAt(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow()
  },
  (t) => [uniqueIndex("event_strategy_key_version_uq").on(t.key, t.version)]
);

export const eventSignals = pgTable(
  "event_signals",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    dedupeKey: varchar("dedupe_key", { length: 200 }).notNull().unique(),
    eventId: uuid("event_id").references(() => economicEvents.id),
    newsEventId: uuid("news_event_id").references(() => newsEvents.id),
    instrumentId: uuid("instrument_id").references(() => instruments.id),
    strategyConfigId: uuid("strategy_config_id").references(() => eventStrategyConfigs.id),
    strategyKey: varchar("strategy_key", { length: 64 }).notNull(),
    strategyVersion: integer("strategy_version").notNull().default(1),
    strategyType: varchar("strategy_type", { length: 32 }).notNull(),
    eventCategory: varchar("event_category", { length: 64 }).notNull(),
    eventName: varchar("event_name", { length: 180 }).notNull(),
    symbol: varchar("symbol", { length: 32 }).notNull(),
    market: varchar("market", { length: 16 }).notNull(),
    timeframe: varchar("timeframe", { length: 8 }).notNull(),
    confirmationTimeframe: varchar("confirmation_timeframe", { length: 8 }),
    direction: varchar("direction", { length: 16 }).notNull(),
    actionClassification: varchar("action_classification", { length: 24 }).notNull().default("NO_TRADE"),
    entryPrice: numeric("entry_price", { precision: 28, scale: 12 }),
    stopLoss: numeric("stop_loss", { precision: 28, scale: 12 }),
    targets: jsonb("targets").$type<Array<{ price: string; rewardRisk: string; allocationPct?: number }>>().notNull().default([]),
    rewardRisk: numeric("reward_risk", { precision: 12, scale: 4 }),
    eventImportance: varchar("event_importance", { length: 16 }).notNull().default("high"),
    riskClassification: varchar("risk_classification", { length: 24 }).notNull().default("HIGH_RISK"),
    scheduledEventAt: timestamp("scheduled_event_at", { withTimezone: true }),
    actualEventAt: timestamp("actual_event_at", { withTimezone: true }),
    sourceReferences: jsonb("source_references").$type<string[]>().notNull().default([]),
    quantitativeEvidence: jsonb("quantitative_evidence").$type<Record<string, unknown>>().notNull().default({}),
    aiAnalysisId: uuid("ai_analysis_id").references(() => newsAiAnalyses.id),
    scoreBreakdown: jsonb("score_breakdown").$type<Record<string, unknown>>().notNull().default({}),
    validationStatus: varchar("validation_status", { length: 24 }).notNull().default("pending_validation"),
    rejectionReason: text("rejection_reason"),
    outcomeStatus: varchar("outcome_status", { length: 24 }).notNull().default("detected"),
    publishedAt: timestamp("published_at", { withTimezone: true }),
    expiresAt: timestamp("expires_at", { withTimezone: true }),
    createdAt: createdAt(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow()
  },
  (t) => [
    index("event_signals_symbol_created_idx").on(t.symbol, t.createdAt),
    index("event_signals_status_idx").on(t.outcomeStatus, t.validationStatus, t.createdAt)
  ]
);

export const eventSignalEvidence = pgTable(
  "event_signal_evidence",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    eventSignalId: uuid("event_signal_id").notNull().references(() => eventSignals.id),
    evidenceType: varchar("evidence_type", { length: 32 }).notNull(),
    sourceRef: varchar("source_ref", { length: 180 }),
    payload: jsonb("payload").$type<Record<string, unknown>>().notNull().default({}),
    createdAt: createdAt()
  },
  (t) => [index("event_signal_evidence_sig_idx").on(t.eventSignalId, t.createdAt)]
);

export const eventSignalOutcomes = pgTable("event_signal_outcomes", {
  id: uuid("id").defaultRandom().primaryKey(),
  eventSignalId: uuid("event_signal_id").notNull().unique().references(() => eventSignals.id),
  status: varchar("status", { length: 24 }).notNull().default("pending"),
  intendedEntry: numeric("intended_entry", { precision: 28, scale: 12 }),
  observedEntryAssumption: numeric("observed_entry_assumption", { precision: 28, scale: 12 }),
  estimatedSlippageBps: numeric("estimated_slippage_bps", { precision: 10, scale: 4 }).notNull().default("0"),
  exitPrice: numeric("exit_price", { precision: 28, scale: 12 }),
  exitTime: timestamp("exit_time", { withTimezone: true }),
  netReturn: numeric("net_return", { precision: 16, scale: 8 }),
  maxFavorableExcursion: numeric("max_favorable_excursion", { precision: 16, scale: 8 }),
  maxAdverseExcursion: numeric("max_adverse_excursion", { precision: 16, scale: 8 }),
  holdingSeconds: integer("holding_seconds"),
  methodology: varchar("methodology", { length: 64 }).notNull().default("stop_first_gap_aware_ohlc"),
  closedReason: varchar("closed_reason", { length: 32 }),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow()
});

export const eventBacktestRuns = pgTable(
  "event_backtest_runs",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    strategyKey: varchar("strategy_key", { length: 64 }).notNull(),
    strategyVersion: integer("strategy_version").notNull().default(1),
    eventCategory: varchar("event_category", { length: 64 }),
    symbol: varchar("symbol", { length: 32 }),
    timeframe: varchar("timeframe", { length: 8 }).notNull(),
    dataset: jsonb("dataset").$type<Record<string, unknown>>().notNull().default({}),
    assumptions: jsonb("assumptions").$type<Record<string, unknown>>().notNull().default({}),
    parameters: jsonb("parameters").$type<Record<string, unknown>>().notNull().default({}),
    metrics: jsonb("metrics").$type<Record<string, unknown>>().notNull().default({}),
    status: varchar("status", { length: 24 }).notNull().default("queued"),
    startedAt: timestamp("started_at", { withTimezone: true }),
    completedAt: timestamp("completed_at", { withTimezone: true }),
    createdAt: createdAt()
  },
  (t) => [index("event_backtest_runs_status_idx").on(t.status, t.createdAt)]
);

export const eventBacktestTrades = pgTable(
  "event_backtest_trades",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    backtestRunId: uuid("backtest_run_id").notNull().references(() => eventBacktestRuns.id),
    eventId: varchar("event_id", { length: 120 }),
    symbol: varchar("symbol", { length: 32 }).notNull(),
    strategyKey: varchar("strategy_key", { length: 64 }).notNull(),
    direction: varchar("direction", { length: 16 }).notNull(),
    entryTime: timestamp("entry_time", { withTimezone: true }).notNull(),
    exitTime: timestamp("exit_time", { withTimezone: true }).notNull(),
    entryPrice: numeric("entry_price", { precision: 28, scale: 12 }).notNull(),
    exitPrice: numeric("exit_price", { precision: 28, scale: 12 }).notNull(),
    grossReturn: numeric("gross_return", { precision: 16, scale: 8 }).notNull(),
    netReturn: numeric("net_return", { precision: 16, scale: 8 }).notNull(),
    slippageBps: numeric("slippage_bps", { precision: 10, scale: 4 }).notNull().default("0"),
    outcome: varchar("outcome", { length: 24 }).notNull(),
    createdAt: createdAt()
  },
  (t) => [index("event_backtest_trades_run_idx").on(t.backtestRunId, t.entryTime)]
);

export const intelligenceReports = pgTable(
  "intelligence_reports",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    reportKey: varchar("report_key", { length: 180 }).notNull().unique(),
    reportType: varchar("report_type", { length: 32 }).notNull(),
    title: text("title").notNull(),
    summary: text("summary").notNull(),
    marketRegime: varchar("market_regime", { length: 32 }).notNull().default("mixed"),
    sections: jsonb("sections").$type<Array<Record<string, unknown>>>().notNull().default([]),
    evidenceRefs: jsonb("evidence_refs").$type<Array<Record<string, unknown>>>().notNull().default([]),
    riskWarnings: jsonb("risk_warnings").$type<string[]>().notNull().default([]),
    generatedAt: timestamp("generated_at", { withTimezone: true }).notNull().defaultNow()
  },
  (t) => [index("intelligence_reports_generated_idx").on(t.generatedAt)]
);

export const intelligenceEvidence = pgTable("intelligence_evidence", {
  id: uuid("id").defaultRandom().primaryKey(),
  reportId: uuid("report_id").notNull().references(() => intelligenceReports.id),
  sourceType: varchar("source_type", { length: 32 }).notNull(),
  sourceId: varchar("source_id", { length: 120 }).notNull(),
  summary: text("summary").notNull(),
  weight: numeric("weight", { precision: 5, scale: 2 }).notNull().default("1.00"),
  createdAt: createdAt()
});

export const marketEventCorrelations = pgTable(
  "market_event_correlations",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    eventId: uuid("event_id").references(() => economicEvents.id),
    newsEventId: uuid("news_event_id").references(() => newsEvents.id),
    symbol: varchar("symbol", { length: 32 }).notNull(),
    timeframe: varchar("timeframe", { length: 8 }).notNull().default("15m"),
    reaction15mPct: numeric("reaction_15m_pct", { precision: 12, scale: 4 }),
    reaction1hPct: numeric("reaction_1h_pct", { precision: 12, scale: 4 }),
    reaction4hPct: numeric("reaction_4h_pct", { precision: 12, scale: 4 }),
    volumeRatio: numeric("volume_ratio", { precision: 10, scale: 4 }),
    volatilityRatio: numeric("volatility_ratio", { precision: 10, scale: 4 }),
    observedAt: timestamp("observed_at", { withTimezone: true }).notNull().defaultNow()
  },
  (t) => [index("market_event_correlations_sym_idx").on(t.symbol, t.observedAt)]
);

export const signalContextRecords = pgTable(
  "signal_context_records",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    technicalSignalId: uuid("technical_signal_id").references(() => signals.id),
    eventSignalId: uuid("event_signal_id").references(() => eventSignals.id),
    symbol: varchar("symbol", { length: 32 }).notNull(),
    timeframe: varchar("timeframe", { length: 8 }).notNull(),
    alignmentStatus: varchar("alignment_status", { length: 32 }).notNull().default("neutral"),
    eventRiskLevel: varchar("event_risk_level", { length: 24 }).notNull().default("normal"),
    recommendation: varchar("recommendation", { length: 32 }).notNull().default("PROCEED_QUANTITATIVE_ONLY"),
    evidenceDimensions: jsonb("evidence_dimensions").$type<Record<string, unknown>>().notNull().default({}),
    nearbyEventIds: jsonb("nearby_event_ids").$type<string[]>().notNull().default([]),
    relatedNewsIds: jsonb("related_news_ids").$type<string[]>().notNull().default([]),
    rationale: jsonb("rationale").$type<string[]>().notNull().default([]),
    createdAt: createdAt()
  },
  (t) => [index("signal_context_tech_sig_idx").on(t.technicalSignalId, t.createdAt)]
);

// ============================================================================
// TRADING KNOWLEDGE BASE (PHASE 4: STRUCTURED + SEARCHABLE + VISUALLY GROUNDED)
// ============================================================================

export const knowledgeSources = pgTable(
  "trading_knowledge_sources",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    sourceId: varchar("source_id", { length: 64 }).notNull().unique(),
    title: text("title").notNull(),
    author: varchar("author", { length: 128 }).notNull().default("Unspecified"),
    filename: text("filename").notNull(),
    fileType: varchar("file_type", { length: 16 }).notNull(),
    sha256: varchar("sha256", { length: 64 }).notNull(),
    sizeBytes: integer("size_bytes").notNull(),
    pageCount: integer("page_count"),
    marketContext: varchar("market_context", { length: 32 }).notNull().default("multi_asset"),
    summary: text("summary").notNull(),
    createdAt: createdAt(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow()
  },
  (t) => [uniqueIndex("trading_knowledge_sources_source_id_idx").on(t.sourceId)]
);

export const knowledgeChunks = pgTable(
  "trading_knowledge_chunks",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    chunkKey: varchar("chunk_key", { length: 128 }).notNull().unique(),
    sourceId: varchar("source_id", { length: 64 })
      .notNull()
      .references(() => knowledgeSources.sourceId),
    sectionTitle: text("section_title").notNull(),
    topicTags: jsonb("topic_tags").$type<string[]>().notNull().default([]),
    marketApplicability: varchar("market_applicability", { length: 32 }).notNull().default("multi_asset"),
    timeframes: jsonb("timeframes").$type<string[]>().notNull().default([]),
    epistemicStatus: varchar("epistemic_status", { length: 24 }).notNull().default("rule"),
    pdfPageIndex1: integer("pdf_page_index_1"),
    pdfPageIndex0: integer("pdf_page_index_0"),
    printedPage: varchar("printed_page", { length: 32 }),
    visualAssetRefs: jsonb("visual_asset_refs").$type<string[]>().notNull().default([]),
    content: text("content").notNull(),
    tokenCount: integer("token_count").notNull().default(0),
    embeddingVector: jsonb("embedding_vector").$type<number[]>().notNull().default([]),
    metadata: jsonb("metadata").$type<Record<string, unknown>>().notNull().default({}),
    createdAt: createdAt()
  },
  (t) => [
    uniqueIndex("trading_knowledge_chunks_key_idx").on(t.chunkKey),
    index("trading_knowledge_chunks_source_page_idx").on(t.sourceId, t.pdfPageIndex1),
    index("trading_knowledge_chunks_epistemic_idx").on(t.epistemicStatus, t.marketApplicability)
  ]
);

export const knowledgeRules = pgTable(
  "trading_knowledge_rules",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    ruleId: varchar("rule_id", { length: 96 }).notNull().unique(),
    sourceId: varchar("source_id", { length: 64 })
      .notNull()
      .references(() => knowledgeSources.sourceId),
    setupName: text("setup_name").notNull(),
    category: varchar("category", { length: 48 }).notNull(),
    direction: varchar("direction", { length: 16 }).notNull().default("BOTH"),
    conditions: jsonb("conditions").$type<string[]>().notNull().default([]),
    trigger: text("trigger").notNull(),
    entryLogic: text("entry_logic").notNull(),
    stopLossLogic: text("stop_loss_logic").notNull(),
    targetLogic: text("target_logic").notNull(),
    noTradeConditions: jsonb("no_trade_conditions").$type<string[]>().notNull().default([]),
    unspecifiedFields: jsonb("unspecified_fields").$type<string[]>().notNull().default([]),
    epistemicStatus: varchar("epistemic_status", { length: 24 }).notNull().default("rule"),
    sourcePageRefs: jsonb("source_page_refs").$type<number[]>().notNull().default([]),
    visualAssetRefs: jsonb("visual_asset_refs").$type<string[]>().notNull().default([]),
    marketApplicability: varchar("market_applicability", { length: 32 }).notNull().default("multi_asset"),
    createdAt: createdAt()
  },
  (t) => [
    uniqueIndex("trading_knowledge_rules_rule_id_idx").on(t.ruleId),
    index("trading_knowledge_rules_source_cat_idx").on(t.sourceId, t.category)
  ]
);

export const knowledgeVisualAssets = pgTable(
  "trading_knowledge_visual_assets",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    assetId: varchar("asset_id", { length: 96 }).notNull().unique(),
    sourceId: varchar("source_id", { length: 64 })
      .notNull()
      .references(() => knowledgeSources.sourceId),
    pdfPageIndex1: integer("pdf_page_index_1"),
    pdfPageIndex0: integer("pdf_page_index_0"),
    printedPage: varchar("printed_page", { length: 32 }),
    assetType: varchar("asset_type", { length: 32 }).notNull(),
    relativePath: text("relative_path").notNull(),
    width: integer("width"),
    height: integer("height"),
    sha256: varchar("sha256", { length: 64 }).notNull(),
    caption: text("caption"),
    createdAt: createdAt()
  },
  (t) => [
    uniqueIndex("trading_knowledge_visual_assets_id_idx").on(t.assetId),
    index("trading_knowledge_visual_assets_source_page_idx").on(t.sourceId, t.pdfPageIndex1)
  ]
);

export const knowledgeConflicts = pgTable(
  "trading_knowledge_conflicts",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    conflictKey: varchar("conflict_key", { length: 96 }).notNull().unique(),
    topic: text("topic").notNull(),
    sourceAId: varchar("source_a_id", { length: 64 }).notNull(),
    sourceAPageRef: varchar("source_a_page_ref", { length: 64 }).notNull(),
    sourceAPosition: text("source_a_position").notNull(),
    sourceBId: varchar("source_b_id", { length: 64 }).notNull(),
    sourceBPageRef: varchar("source_b_page_ref", { length: 64 }).notNull(),
    sourceBPosition: text("source_b_position").notNull(),
    severity: varchar("severity", { length: 16 }).notNull().default("moderate"),
    resolutionGuidance: text("resolution_guidance").notNull(),
    createdAt: createdAt()
  },
  (t) => [uniqueIndex("trading_knowledge_conflicts_key_idx").on(t.conflictKey)]
);

export const researchHypotheses = pgTable("research_hypotheses", {
  id: uuid("id").defaultRandom().primaryKey(),
  hypothesisId: varchar("hypothesis_id", { length: 64 }).notNull().unique(),
  candidateName: varchar("candidate_name", { length: 180 }).notNull(),
  strategyKey: varchar("strategy_key", { length: 64 }).notNull(),
  researchFamily: varchar("research_family", { length: 64 }).notNull(),
  sourceReferences: jsonb("source_references").$type<string[]>().notNull().default([]),
  sourcePageRefs: jsonb("source_page_refs").$type<string[]>().notNull().default([]),
  specification: jsonb("specification").$type<Record<string, unknown>>().notNull().default({}),
  implementationVersion: varchar("implementation_version", { length: 32 }).notNull(),
  createdAt: createdAt(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow()
});

export const researchValidationRuns = pgTable(
  "research_validation_runs",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    hypothesisId: varchar("hypothesis_id", { length: 64 }).notNull(),
    datasetVersion: varchar("dataset_version", { length: 64 }).notNull(),
    costModelVersion: varchar("cost_model_version", { length: 32 }).notNull(),
    overallMetrics: jsonb("overall_metrics").$type<Record<string, unknown>>().notNull().default({}),
    oosMetrics: jsonb("oos_metrics").$type<Record<string, unknown>>().notNull().default({}),
    walkForwardResults: jsonb("walk_forward_results").$type<unknown[]>().notNull().default([]),
    costSensitivity: jsonb("cost_sensitivity").$type<Record<string, unknown>>().notNull().default({}),
    parameterSensitivity: jsonb("parameter_sensitivity").$type<Record<string, unknown>>().notNull().default({}),
    baselineComparisons: jsonb("baseline_comparisons").$type<Record<string, unknown>>().notNull().default({}),
    failureReasons: jsonb("failure_reasons").$type<string[]>().notNull().default([]),
    createdAt: createdAt()
  },
  (t) => [index("research_val_hypothesis_idx").on(t.hypothesisId, t.createdAt)]
);

export const agentEvaluationRuns = pgTable(
  "agent_evaluation_runs",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    datasetVersion: varchar("dataset_version", { length: 64 }).notNull(),
    topK: integer("top_k").notNull(),
    totalCases: integer("total_cases").notNull(),
    passedCases: integer("passed_cases").notNull(),
    failedCases: integer("failed_cases").notNull(),
    metrics: jsonb("metrics").$type<Record<string, unknown>>().notNull().default({}),
    caseResults: jsonb("case_results").$type<unknown[]>().notNull().default([]),
    createdAt: createdAt()
  },
  (t) => [index("agent_eval_created_idx").on(t.createdAt)]
);

export const researchPromotionDecisions = pgTable(
  "research_promotion_decisions",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    candidateId: varchar("candidate_id", { length: 64 }).notNull(),
    strategyKey: varchar("strategy_key", { length: 64 }).notNull(),
    promotionState: varchar("promotion_state", { length: 32 }).notNull(),
    decision: varchar("decision", { length: 32 }).notNull(),
    compositeScore: numeric("composite_score", { precision: 8, scale: 2 }).notNull(),
    datasetVersion: varchar("dataset_version", { length: 64 }).notNull(),
    costModelVersion: varchar("cost_model_version", { length: 32 }).notNull(),
    candidateVersion: varchar("candidate_version", { length: 32 }).notNull(),
    thresholds: jsonb("thresholds").$type<Record<string, unknown>>().notNull().default({}),
    checks: jsonb("checks").$type<unknown[]>().notNull().default([]),
    failedChecks: jsonb("failed_checks").$type<string[]>().notNull().default([]),
    missingEvidence: jsonb("missing_evidence").$type<string[]>().notNull().default([]),
    dimensions: jsonb("dimensions").$type<Record<string, unknown>>().notNull().default({}),
    explanation: text("explanation").notNull(),
    reviewerStatus: varchar("reviewer_status", { length: 32 }).notNull().default("automated_gate_only"),
    createdAt: createdAt()
  },
  (t) => [index("research_promo_candidate_idx").on(t.candidateId, t.createdAt)]
);

export const marketIntelligenceSnapshots = pgTable(
  "market_intelligence_snapshots",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    snapshotId: varchar("snapshot_id", { length: 64 }).notNull().unique(),
    symbol: varchar("symbol", { length: 32 }).notNull(),
    market: varchar("market", { length: 16 }).notNull(),
    provider: varchar("provider", { length: 32 }).notNull(),
    snapshotTimestamp: timestamp("snapshot_timestamp", { withTimezone: true }).notNull(),
    dataQualityState: varchar("data_quality_state", { length: 24 }).notNull(),
    intelligenceState: varchar("intelligence_state", { length: 24 }).notNull(),
    aiStatus: varchar("ai_status", { length: 24 }).notNull().default("AI_UNAVAILABLE"),
    primaryRegime: varchar("primary_regime", { length: 32 }).notNull(),
    higherTimeframeBias: varchar("higher_timeframe_bias", { length: 24 }).notNull(),
    structuralAlignment: varchar("structural_alignment", { length: 32 }).notNull(),
    payload: jsonb("payload").$type<Record<string, unknown>>().notNull().default({}),
    calculationVersions: jsonb("calculation_versions").$type<Record<string, unknown>>().notNull().default({}),
    createdAt: createdAt()
  },
  (t) => [index("mis_symbol_ts_idx").on(t.symbol, t.snapshotTimestamp)]
);

export const marketRegimeObservations = pgTable(
  "market_regime_observations",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    symbol: varchar("symbol", { length: 32 }).notNull(),
    timeframe: varchar("timeframe", { length: 8 }).notNull(),
    observedAt: timestamp("observed_at", { withTimezone: true }).notNull(),
    regime: varchar("regime", { length: 32 }).notNull(),
    volatilityState: varchar("volatility_state", { length: 24 }).notNull(),
    directionalBias: varchar("directional_bias", { length: 16 }).notNull(),
    evidenceStrength: integer("evidence_strength").notNull(),
    dataQualityState: varchar("data_quality_state", { length: 24 }).notNull(),
    metrics: jsonb("metrics").$type<Record<string, unknown>>().notNull().default({}),
    createdAt: createdAt()
  },
  (t) => [index("mro_sym_tf_ts_idx").on(t.symbol, t.timeframe, t.observedAt)]
);

export const crossMarketRelationships = pgTable(
  "cross_market_relationships",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    symbolA: varchar("symbol_a", { length: 32 }).notNull(),
    symbolB: varchar("symbol_b", { length: 32 }).notNull(),
    timeframe: varchar("timeframe", { length: 8 }).notNull(),
    observedAt: timestamp("observed_at", { withTimezone: true }).notNull(),
    windowBars: integer("window_bars").notNull(),
    sampleSize: integer("sample_size").notNull(),
    pearsonCorrelation: numeric("pearson_correlation", { precision: 8, scale: 4 }),
    spearmanCorrelation: numeric("spearman_correlation", { precision: 8, scale: 4 }),
    stability: varchar("stability", { length: 24 }).notNull(),
    relativeStrengthPct: numeric("relative_strength_pct", { precision: 10, scale: 4 }),
    createdAt: createdAt()
  },
  (t) => [index("xmk_pair_tf_ts_idx").on(t.symbolA, t.symbolB, t.timeframe, t.observedAt)]
);

export const shadowSignalEvaluations = pgTable(
  "shadow_signal_evaluations",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    evaluationKey: varchar("evaluation_key", { length: 180 }).notNull().unique(),
    snapshotId: varchar("snapshot_id", { length: 64 }).notNull(),
    symbol: varchar("symbol", { length: 32 }).notNull(),
    timeframe: varchar("timeframe", { length: 8 }).notNull(),
    strategyKey: varchar("strategy_key", { length: 64 }).notNull(),
    strategyVersion: integer("strategy_version").notNull(),
    direction: varchar("direction", { length: 8 }).notNull(),
    eligible: boolean("eligible").notNull(),
    hardBlockers: jsonb("hard_blockers").$type<string[]>().notNull().default([]),
    advisoryWarnings: jsonb("advisory_warnings").$type<string[]>().notNull().default([]),
    preservedLevels: jsonb("preserved_levels").$type<Record<string, unknown>>().notNull().default({}),
    explanation: jsonb("explanation").$type<Record<string, unknown>>().notNull().default({}),
    evaluatedAt: timestamp("evaluated_at", { withTimezone: true }).notNull(),
    lifecycleState: varchar("lifecycle_state", { length: 32 }).notNull().default("DETECTED"),
    outcomeStatus: varchar("outcome_status", { length: 32 }).notNull().default("PENDING"),
    resolved: boolean("resolved").notNull().default(false),
    ambiguous: boolean("ambiguous").notNull().default(false),
    exitPrice: numeric("exit_price", { precision: 28, scale: 12 }),
    exitTime: timestamp("exit_time", { withTimezone: true }),
    netReturnPct: numeric("net_return_pct", { precision: 12, scale: 6 }),
    netR: numeric("net_r", { precision: 12, scale: 4 }),
    maePct: numeric("mae_pct", { precision: 12, scale: 4 }),
    mfePct: numeric("mfe_pct", { precision: 12, scale: 4 }),
    holdingHours: numeric("holding_hours", { precision: 10, scale: 2 }),
    expiresAt: timestamp("expires_at", { withTimezone: true }),
    lastTrackedCandleAt: timestamp("last_tracked_candle_at", { withTimezone: true }),
    calculationVersion: varchar("calculation_version", { length: 32 }).notNull().default("shadow-lifecycle-v2"),
    createdAt: createdAt()
  },
  (t) => [index("shadow_sig_sym_strat_idx").on(t.symbol, t.strategyKey, t.evaluatedAt)]
);

export const shadowSignalTransitions = pgTable(
  "shadow_signal_transitions",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    evaluationId: uuid("evaluation_id").notNull().references(() => shadowSignalEvaluations.id, { onDelete: "cascade" }),
    fromState: varchar("from_state", { length: 32 }),
    toState: varchar("to_state", { length: 32 }).notNull(),
    transitionTimestamp: timestamp("transition_timestamp", { withTimezone: true }).notNull(),
    trigger: varchar("trigger", { length: 96 }).notNull(),
    candleRef: varchar("candle_ref", { length: 128 }).notNull(),
    priceEvidence: numeric("price_evidence", { precision: 28, scale: 12 }).notNull(),
    calculationVersion: varchar("calculation_version", { length: 32 }).notNull().default("shadow-lifecycle-v2"),
    createdAt: createdAt()
  }
);

export const shadowJobRuns = pgTable(
  "shadow_job_runs",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    jobId: varchar("job_id", { length: 160 }).notNull().unique(),
    jobType: varchar("job_type", { length: 48 }).notNull().default("shadow_cycle"),
    status: varchar("status", { length: 24 }).notNull(),
    startedAt: timestamp("started_at", { withTimezone: true }).defaultNow().notNull(),
    finishedAt: timestamp("finished_at", { withTimezone: true }),
    durationMs: integer("duration_ms"),
    instrumentsProcessed: integer("instruments_processed").notNull().default(0),
    instrumentsSkipped: integer("instruments_skipped").notNull().default(0),
    timeframes: jsonb("timeframes").$type<string[]>().notNull().default([]),
    setupsDetected: integer("setups_detected").notNull().default(0),
    evaluationsCreated: integer("evaluations_created").notNull().default(0),
    outcomesUpdated: integer("outcomes_updated").notNull().default(0),
    errorMessage: text("error_message"),
    details: jsonb("details").$type<Record<string, unknown>>().notNull().default({}),
    createdAt: createdAt()
  }
);

export const shadowCheckpoints = pgTable(
  "shadow_checkpoints",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    symbol: varchar("symbol", { length: 32 }).notNull(),
    timeframe: varchar("timeframe", { length: 8 }).notNull(),
    lastCandleCloseTime: timestamp("last_candle_close_time", { withTimezone: true }).notNull(),
    lastSnapshotId: varchar("last_snapshot_id", { length: 64 }),
    lastJobId: varchar("last_job_id", { length: 160 }),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull()
  }
);

export const shadowReports = pgTable(
  "shadow_reports",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    reportKey: varchar("report_key", { length: 160 }).notNull().unique(),
    reportType: varchar("report_type", { length: 16 }).notNull(),
    periodStart: timestamp("period_start", { withTimezone: true }).notNull(),
    periodEnd: timestamp("period_end", { withTimezone: true }).notNull(),
    calculationVersion: varchar("calculation_version", { length: 32 }).notNull(),
    payload: jsonb("payload").$type<Record<string, unknown>>().notNull().default({}),
    generatedAt: timestamp("generated_at", { withTimezone: true }).defaultNow().notNull()
  }
);

export const marketEvents = pgTable(
  "market_events",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    eventKey: varchar("event_key", { length: 96 }).notNull().unique(),
    instrument: varchar("instrument", { length: 32 }).notNull(),
    provider: varchar("provider", { length: 32 }).notNull(),
    eventType: varchar("event_type", { length: 48 }).notNull(),
    direction: varchar("direction", { length: 16 }).notNull(),
    timeframe: varchar("timeframe", { length: 8 }).notNull(),
    originTimestamp: timestamp("origin_timestamp", { withTimezone: true }).notNull(),
    confirmationTimestamp: timestamp("confirmation_timestamp", { withTimezone: true }).notNull(),
    expiresAtTimestamp: timestamp("expires_at_timestamp", { withTimezone: true }).notNull(),
    referencePrice: numeric("reference_price", { precision: 28, scale: 12 }).notNull(),
    structuralLevel: numeric("structural_level", { precision: 28, scale: 12 }).notNull(),
    parentEventKey: varchar("parent_event_key", { length: 96 }),
    detectionVersion: varchar("detection_version", { length: 32 }).notNull().default("evt-v1"),
    state: varchar("state", { length: 24 }).notNull().default("ACTIVE"),
    eventMetadata: jsonb("event_metadata").$type<Record<string, unknown>>().notNull().default({}),
    createdAt: createdAt(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull()
  },
  (t) => [
    index("mkt_events_inst_tf_conf_idx").on(t.instrument, t.timeframe, t.confirmationTimestamp),
    index("mkt_events_type_state_exp_idx").on(t.eventType, t.state, t.expiresAtTimestamp)
  ]
);

export const marketEventTransitions = pgTable(
  "market_event_transitions",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    eventId: uuid("event_id").notNull().references(() => marketEvents.id, { onDelete: "cascade" }),
    eventKey: varchar("event_key", { length: 96 }).notNull(),
    fromState: varchar("from_state", { length: 24 }),
    toState: varchar("to_state", { length: 24 }).notNull(),
    transitionTimestamp: timestamp("transition_timestamp", { withTimezone: true }).notNull(),
    reason: varchar("reason", { length: 128 }).notNull(),
    candleRef: varchar("candle_ref", { length: 128 }),
    createdAt: createdAt()
  },
  (t) => [
    uniqueIndex("mkt_event_trans_uq").on(t.eventId, t.toState, t.transitionTimestamp),
    index("mkt_event_trans_key_idx").on(t.eventKey, t.transitionTimestamp)
  ]
);

export const marketEventClusters = pgTable(
  "market_event_clusters",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    clusterKey: varchar("cluster_key", { length: 96 }).notNull().unique(),
    clusterVersion: varchar("cluster_version", { length: 32 }).notNull().default("cluster-v1"),
    detectionTimestamp: timestamp("detection_timestamp", { withTimezone: true }).notNull(),
    windowMs: integer("window_ms").notNull(),
    timeframe: varchar("timeframe", { length: 8 }).notNull(),
    dominantDirection: varchar("dominant_direction", { length: 16 }).notNull(),
    leadInstrument: varchar("lead_instrument", { length: 32 }),
    memberEventKeys: jsonb("member_event_keys").$type<string[]>().notNull().default([]),
    memberInstruments: jsonb("member_instruments").$type<string[]>().notNull().default([]),
    directionalAlignmentPct: numeric("directional_alignment_pct", { precision: 6, scale: 2 }).notNull(),
    avgBtcCorrelation: numeric("avg_btc_correlation", { precision: 8, scale: 4 }),
    evidenceStrength: integer("evidence_strength").notNull().default(0),
    notes: jsonb("notes").$type<string[]>().notNull().default([]),
    createdAt: createdAt()
  },
  (t) => [index("mkt_event_clusters_ts_idx").on(t.detectionTimestamp)]
);

export const strategySignals = pgTable(
  "strategy_signals",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    signalKey: varchar("signal_key", { length: 96 }).notNull().unique(),
    eventId: uuid("event_id").notNull().references(() => marketEvents.id, { onDelete: "restrict" }),
    eventKey: varchar("event_key", { length: 96 }).notNull(),
    strategyId: varchar("strategy_id", { length: 64 }).notNull(),
    strategyVersion: integer("strategy_version").notNull(),
    configHash: varchar("config_hash", { length: 64 }).notNull(),
    instrument: varchar("instrument", { length: 32 }).notNull(),
    provider: varchar("provider", { length: 32 }).notNull(),
    timeframe: varchar("timeframe", { length: 8 }).notNull(),
    direction: varchar("direction", { length: 8 }).notNull(),
    status: varchar("status", { length: 32 }).notNull().default("SHADOW_CANDIDATE"),
    entryPrice: numeric("entry_price", { precision: 28, scale: 12 }).notNull(),
    stopLoss: numeric("stop_loss", { precision: 28, scale: 12 }).notNull(),
    targets: jsonb("targets").$type<number[]>().notNull().default([]),
    evaluatedAt: timestamp("evaluated_at", { withTimezone: true }).notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    metadata: jsonb("metadata").$type<Record<string, unknown>>().notNull().default({}),
    createdAt: createdAt(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull()
  },
  (t) => [
    uniqueIndex("strat_sig_event_strat_uq").on(t.eventKey, t.strategyId, t.strategyVersion, t.direction, t.timeframe),
    index("strat_sig_inst_strat_idx").on(t.instrument, t.strategyId, t.evaluatedAt)
  ]
);

export const strategySignalTransitions = pgTable(
  "strategy_signal_transitions",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    signalId: uuid("signal_id").notNull().references(() => strategySignals.id, { onDelete: "cascade" }),
    signalKey: varchar("signal_key", { length: 96 }).notNull(),
    fromState: varchar("from_state", { length: 32 }),
    toState: varchar("to_state", { length: 32 }).notNull(),
    transitionTimestamp: timestamp("transition_timestamp", { withTimezone: true }).notNull(),
    reason: varchar("reason", { length: 128 }).notNull(),
    createdAt: createdAt()
  },
  (t) => [uniqueIndex("strat_sig_trans_uq").on(t.signalId, t.toState, t.transitionTimestamp)]
);

export const strategyEvaluationRegistry = pgTable("strategy_evaluation_registry", {
  id: uuid("id").defaultRandom().primaryKey(),
  strategyId: varchar("strategy_id", { length: 64 }).notNull().unique(),
  strategyVersion: integer("strategy_version").notNull(),
  configHash: varchar("config_hash", { length: 64 }).notNull(),
  enabled: boolean("enabled").notNull().default(false),
  approved: boolean("approved").notNull().default(false),
  isResearchOnly: boolean("is_research_only").notNull().default(false),
  applicableInstruments: jsonb("applicable_instruments").$type<string[]>().notNull().default(["*"]),
  applicableTimeframes: jsonb("applicable_timeframes").$type<string[]>().notNull().default([]),
  requiredEventTypes: jsonb("required_event_types").$type<string[]>().notNull().default([]),
  requiredDataFields: jsonb("required_data_fields").$type<string[]>().notNull().default([]),
  requiredIntelligenceContext: jsonb("required_intelligence_context").$type<string[]>().notNull().default([]),
  riskConstraints: jsonb("risk_constraints").$type<Record<string, unknown>>().notNull().default({}),
  reentryPolicy: jsonb("reentry_policy").$type<Record<string, unknown>>().notNull().default({}),
  validationVersion: varchar("validation_version", { length: 32 }).notNull().default("sig-pipe-v2"),
  createdAt: createdAt(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull()
});

export const strategyRejections = pgTable(
  "strategy_rejections",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    rejectionKey: varchar("rejection_key", { length: 96 }).notNull().unique(),
    eventKey: varchar("event_key", { length: 96 }),
    strategyId: varchar("strategy_id", { length: 64 }).notNull(),
    strategyVersion: integer("strategy_version").notNull(),
    instrument: varchar("instrument", { length: 32 }).notNull(),
    timeframe: varchar("timeframe", { length: 8 }).notNull(),
    direction: varchar("direction", { length: 8 }),
    rejectionCode: varchar("rejection_code", { length: 48 }).notNull(),
    stage: varchar("stage", { length: 32 }).notNull(),
    reason: text("reason").notNull(),
    evaluatedAt: timestamp("evaluated_at", { withTimezone: true }).notNull(),
    createdAt: createdAt()
  },
  (t) => [
    index("strat_rej_code_eval_idx").on(t.rejectionCode, t.evaluatedAt),
    index("strat_rej_inst_strat_idx").on(t.instrument, t.strategyId, t.evaluatedAt)
  ]
);

export const riskModelVersions = pgTable("risk_model_versions", {
  id: uuid("id").defaultRandom().primaryKey(),
  version: varchar("version", { length: 48 }).notNull().unique(),
  configHash: varchar("config_hash", { length: 64 }).notNull(),
  specification: jsonb("specification").$type<Record<string, unknown>>().notNull().default({}),
  createdAt: createdAt()
});

export const riskAssessments = pgTable(
  "risk_assessments",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    assessmentKey: varchar("assessment_key", { length: 96 }).notNull().unique(),
    signalKey: varchar("signal_key", { length: 96 }).notNull(),
    riskModelVersion: varchar("risk_model_version", { length: 48 }).notNull(),
    configHash: varchar("config_hash", { length: 64 }).notNull(),
    valid: boolean("valid").notNull(),
    initialRisk: jsonb("initial_risk").$type<Record<string, unknown>>().notNull(),
    positionSizing: jsonb("position_sizing").$type<Record<string, unknown>>().notNull(),
    portfolioLimits: jsonb("portfolio_limits").$type<Record<string, unknown> | null>(),
    rejections: jsonb("rejections").$type<string[]>().notNull().default([]),
    warnings: jsonb("warnings").$type<string[]>().notNull().default([]),
    actualUserAccountExposureKnown: boolean("actual_user_account_exposure_known").notNull().default(false),
    createdAt: createdAt()
  },
  (t) => [index("risk_assess_sig_idx").on(t.signalKey, t.createdAt)]
);

export const hypotheticalPositions = pgTable(
  "hypothetical_positions",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    positionKey: varchar("position_key", { length: 128 }).notNull().unique(),
    experimentId: varchar("experiment_id", { length: 96 }).notNull(),
    signalKey: varchar("signal_key", { length: 96 }).notNull(),
    strategyId: varchar("strategy_id", { length: 64 }).notNull(),
    instrument: varchar("instrument", { length: 32 }).notNull(),
    timeframe: varchar("timeframe", { length: 8 }).notNull(),
    direction: varchar("direction", { length: 8 }).notNull(),
    entryTimestamp: timestamp("entry_timestamp", { withTimezone: true }).notNull(),
    exitTimestamp: timestamp("exit_timestamp", { withTimezone: true }),
    entryPrice: numeric("entry_price", { precision: 28, scale: 12 }).notNull(),
    stopLossPrice: numeric("stop_loss_price", { precision: 28, scale: 12 }).notNull(),
    effectiveStopLossPrice: numeric("effective_stop_loss_price", { precision: 28, scale: 12 }).notNull(),
    targets: jsonb("targets").$type<number[]>().notNull().default([]),
    status: varchar("status", { length: 32 }).notNull(),
    resolved: boolean("resolved").notNull(),
    ambiguous: boolean("ambiguous").notNull(),
    costModelVersion: varchar("cost_model_version", { length: 48 }).notNull(),
    grossReturnPct: numeric("gross_return_pct", { precision: 12, scale: 4 }),
    netReturnPct: numeric("net_return_pct", { precision: 12, scale: 4 }),
    realizedR: numeric("realized_r", { precision: 12, scale: 4 }),
    netR: numeric("net_r", { precision: 12, scale: 4 }),
    exitLegs: jsonb("exit_legs").$type<unknown[]>().notNull().default([]),
    createdAt: createdAt()
  },
  (t) => [
    index("hypo_pos_exp_strat_idx").on(t.experimentId, t.strategyId, t.entryTimestamp),
    index("hypo_pos_inst_idx").on(t.instrument, t.entryTimestamp)
  ]
);

export const tradeExcursions = pgTable(
  "trade_excursions",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    positionKey: varchar("position_key", { length: 128 }).notNull().unique(),
    maePrice: numeric("mae_price", { precision: 28, scale: 12 }).notNull(),
    mfePrice: numeric("mfe_price", { precision: 28, scale: 12 }).notNull(),
    maePct: numeric("mae_pct", { precision: 12, scale: 4 }).notNull(),
    mfePct: numeric("mfe_pct", { precision: 12, scale: 4 }).notNull(),
    maeR: numeric("mae_r", { precision: 12, scale: 4 }).notNull(),
    mfeR: numeric("mfe_r", { precision: 12, scale: 4 }).notNull(),
    timeToMaeMs: integer("time_to_mae_ms").notNull(),
    timeToMfeMs: integer("time_to_mfe_ms").notNull(),
    holdingHours: numeric("holding_hours", { precision: 12, scale: 2 }).notNull(),
    uncapturedFavorableR: numeric("uncaptured_favorable_r", { precision: 12, scale: 4 }),
    hadLargeMfeBeforeStop: boolean("had_large_mfe_before_stop").notNull().default(false),
    immediateAdverseMove: boolean("immediate_adverse_move").notNull().default(false),
    createdAt: createdAt()
  }
);

export const portfolioEquitySnapshots = pgTable(
  "portfolio_equity_snapshots",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    experimentId: varchar("experiment_id", { length: 96 }).notNull(),
    snapshotTimestamp: timestamp("snapshot_timestamp", { withTimezone: true }).notNull(),
    equity: numeric("equity", { precision: 18, scale: 2 }).notNull(),
    peakEquity: numeric("peak_equity", { precision: 18, scale: 2 }).notNull(),
    drawdownPct: numeric("drawdown_pct", { precision: 10, scale: 4 }).notNull(),
    openPositions: integer("open_positions").notNull(),
    tradeId: varchar("trade_id", { length: 128 }).notNull(),
    createdAt: createdAt()
  },
  (t) => [uniqueIndex("port_eq_exp_ts_trade_uq").on(t.experimentId, t.snapshotTimestamp, t.tradeId)]
);

export const drawdownEvents = pgTable(
  "drawdown_events",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    experimentId: varchar("experiment_id", { length: 96 }).notNull(),
    peakTimestamp: timestamp("peak_timestamp", { withTimezone: true }).notNull(),
    troughTimestamp: timestamp("trough_timestamp", { withTimezone: true }).notNull(),
    recoveryTimestamp: timestamp("recovery_timestamp", { withTimezone: true }),
    peakEquity: numeric("peak_equity", { precision: 18, scale: 2 }).notNull(),
    troughEquity: numeric("trough_equity", { precision: 18, scale: 2 }).notNull(),
    drawdownPct: numeric("drawdown_pct", { precision: 10, scale: 4 }).notNull(),
    durationToTroughHours: numeric("duration_to_trough_hours", { precision: 12, scale: 2 }).notNull(),
    recoveryDurationHours: numeric("recovery_duration_hours", { precision: 12, scale: 2 }),
    totalUnderWaterHours: numeric("total_under_water_hours", { precision: 12, scale: 2 }).notNull(),
    contributingSymbols: jsonb("contributing_symbols").$type<string[]>().notNull().default([]),
    tradeCountInDrawdown: integer("trade_count_in_drawdown").notNull(),
    createdAt: createdAt()
  },
  (t) => [index("dd_events_exp_idx").on(t.experimentId, t.drawdownPct)]
);

export const strategyRiskDiagnostics = pgTable(
  "strategy_risk_diagnostics",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    experimentId: varchar("experiment_id", { length: 96 }).notNull().unique(),
    strategyId: varchar("strategy_id", { length: 64 }).notNull(),
    costModelVersion: varchar("cost_model_version", { length: 48 }).notNull(),
    datasetHash: varchar("dataset_hash", { length: 64 }).notNull(),
    configHash: varchar("config_hash", { length: 64 }).notNull(),
    qualificationState: varchar("qualification_state", { length: 32 }).notNull(),
    summary: jsonb("summary").$type<Record<string, unknown>>().notNull().default({}),
    failureAttribution: jsonb("failure_attribution").$type<Record<string, unknown>>().notNull().default({}),
    createdAt: createdAt()
  },
  (t) => [index("strat_risk_diag_strat_idx").on(t.strategyId, t.createdAt)]
);

export const marketRegimeTransitions = pgTable(
  "market_regime_transitions",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    transitionKey: varchar("transition_key", { length: 96 }).notNull().unique(),
    instrument: varchar("instrument", { length: 32 }).notNull(),
    timeframe: varchar("timeframe", { length: 8 }).notNull(),
    dimension: varchar("dimension", { length: 24 }).notNull(),
    fromState: varchar("from_state", { length: 48 }).notNull(),
    toState: varchar("to_state", { length: 48 }).notNull(),
    durationInPriorBars: integer("duration_in_prior_bars").notNull(),
    transitionTimestamp: timestamp("transition_timestamp", { withTimezone: true }).notNull(),
    regimeVersion: varchar("regime_version", { length: 32 }).notNull().default("regime-v2"),
    createdAt: createdAt()
  },
  (t) => [index("mrt_inst_tf_ts_idx").on(t.instrument, t.timeframe, t.transitionTimestamp)]
);

export const strategyRegimeEvaluations = pgTable(
  "strategy_regime_evaluations",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    evaluationKey: varchar("evaluation_key", { length: 128 }).notNull().unique(),
    experimentId: varchar("experiment_id", { length: 96 }).notNull(),
    strategyId: varchar("strategy_id", { length: 64 }).notNull(),
    timeframe: varchar("timeframe", { length: 8 }).notNull(),
    direction: varchar("direction", { length: 8 }).notNull(),
    trendState: varchar("trend_state", { length: 32 }).notNull(),
    volatilityState: varchar("volatility_state", { length: 24 }).notNull(),
    structureState: varchar("structure_state", { length: 32 }).notNull(),
    participationState: varchar("participation_state", { length: 32 }).notNull(),
    tradeCount: integer("trade_count").notNull(),
    profitFactor: numeric("profit_factor", { precision: 12, scale: 4 }).notNull(),
    avgNetR: numeric("avg_net_r", { precision: 12, scale: 4 }).notNull(),
    maxDrawdownPct: numeric("max_drawdown_pct", { precision: 10, scale: 4 }).notNull(),
    createdAt: createdAt()
  },
  (t) => [index("sre_strat_tf_idx").on(t.strategyId, t.timeframe, t.trendState)]
);

export const specializationExperiments = pgTable("specialization_experiments", {
  id: uuid("id").defaultRandom().primaryKey(),
  experimentId: varchar("experiment_id", { length: 96 }).notNull().unique(),
  strategyId: varchar("strategy_id", { length: 64 }).notNull(),
  strategyVersion: varchar("strategy_version", { length: 32 }).notNull(),
  timeframe: varchar("timeframe", { length: 8 }).notNull(),
  hypothesis: text("hypothesis").notNull(),
  configHash: varchar("config_hash", { length: 64 }).notNull(),
  datasetHash: varchar("dataset_hash", { length: 64 }).notNull(),
  regimeVersion: varchar("regime_version", { length: 32 }).notNull().default("regime-v2"),
  costModelVersion: varchar("cost_model_version", { length: 48 }).notNull(),
  qualificationState: varchar("qualification_state", { length: 32 }).notNull(),
  enabled: boolean("enabled").notNull().default(false),
  approved: boolean("approved").notNull().default(false),
  createdAt: createdAt()
});

export const specializationExperimentResults = pgTable(
  "specialization_experiment_results",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    resultKey: varchar("result_key", { length: 128 }).notNull().unique(),
    experimentId: varchar("experiment_id", { length: 96 }).notNull(),
    costModelVersion: varchar("cost_model_version", { length: 48 }).notNull(),
    partition: varchar("partition", { length: 24 }).notNull(),
    tradeCount: integer("trade_count").notNull(),
    profitFactor: numeric("profit_factor", { precision: 12, scale: 4 }).notNull(),
    avgNetR: numeric("avg_net_r", { precision: 12, scale: 4 }).notNull(),
    maxDrawdownPct: numeric("max_drawdown_pct", { precision: 10, scale: 4 }).notNull(),
    ciLow: numeric("ci_low", { precision: 12, scale: 4 }),
    ciHigh: numeric("ci_high", { precision: 12, scale: 4 }),
    failedChecks: jsonb("failed_checks").$type<string[]>().notNull().default([]),
    createdAt: createdAt()
  },
  (t) => [index("ser_exp_idx").on(t.experimentId, t.costModelVersion)]
);

export const historicalDatasetVersions = pgTable("historical_dataset_versions", {
  id: uuid("id").defaultRandom().primaryKey(),
  datasetId: varchar("dataset_id", { length: 64 }).notNull().unique(),
  provider: varchar("provider", { length: 32 }).notNull(),
  sha256: varchar("sha256", { length: 64 }).notNull(),
  totalCandles: integer("total_candles").notNull(),
  symbols: jsonb("symbols").$type<string[]>().notNull().default([]),
  timeframes: jsonb("timeframes").$type<string[]>().notNull().default([]),
  startTimestamp: timestamp("start_timestamp", { withTimezone: true }).notNull(),
  endTimestamp: timestamp("end_timestamp", { withTimezone: true }).notNull(),
  qualityReport: jsonb("quality_report").$type<Record<string, unknown>>().notNull().default({}),
  createdAt: createdAt()
});

export const robustnessExperiments = pgTable("robustness_experiments", {
  id: uuid("id").defaultRandom().primaryKey(),
  experimentId: varchar("experiment_id", { length: 96 }).notNull().unique(),
  datasetId: varchar("dataset_id", { length: 64 }).notNull(),
  datasetHash: varchar("dataset_hash", { length: 64 }).notNull(),
  configHash: varchar("config_hash", { length: 64 }).notNull(),
  strategyId: varchar("strategy_id", { length: 64 }).notNull(),
  strategyVersion: varchar("strategy_version", { length: 32 }).notNull(),
  timeframe: varchar("timeframe", { length: 8 }).notNull(),
  costModelVersion: varchar("cost_model_version", { length: 48 }).notNull(),
  riskModelVersion: varchar("risk_model_version", { length: 48 }).notNull(),
  status: varchar("status", { length: 32 }).notNull(),
  qualificationState: varchar("qualification_state", { length: 32 }).notNull(),
  metrics: jsonb("metrics").$type<Record<string, unknown>>().notNull().default({}),
  enabled: boolean("enabled").notNull().default(false),
  approved: boolean("approved").notNull().default(false),
  createdAt: createdAt()
});

export const robustnessExperimentFolds = pgTable(
  "robustness_experiment_folds",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    foldKey: varchar("fold_key", { length: 128 }).notNull().unique(),
    experimentId: varchar("experiment_id", { length: 96 }).notNull(),
    foldIndex: integer("fold_index").notNull(),
    trainStart: timestamp("train_start", { withTimezone: true }).notNull(),
    trainEnd: timestamp("train_end", { withTimezone: true }).notNull(),
    valEnd: timestamp("val_end", { withTimezone: true }).notNull(),
    testEnd: timestamp("test_end", { withTimezone: true }).notNull(),
    trainTrades: integer("train_trades").notNull(),
    valTrades: integer("val_trades").notNull(),
    testTrades: integer("test_trades").notNull(),
    purgedCount: integer("purged_count").notNull().default(0),
    trainPf: numeric("train_pf", { precision: 12, scale: 4 }).notNull(),
    testPf: numeric("test_pf", { precision: 12, scale: 4 }).notNull(),
    testAvgNetR: numeric("test_avg_net_r", { precision: 12, scale: 4 }).notNull(),
    testMaxDrawdownPct: numeric("test_max_drawdown_pct", { precision: 10, scale: 4 }).notNull(),
    positiveFold: boolean("positive_fold").notNull(),
    createdAt: createdAt()
  },
  (t) => [index("ref_exp_fold_idx").on(t.experimentId, t.foldIndex)]
);

export const dependenceAnalysisResults = pgTable("dependence_analysis_results", {
  id: uuid("id").defaultRandom().primaryKey(),
  analysisKey: varchar("analysis_key", { length: 128 }).notNull().unique(),
  experimentId: varchar("experiment_id", { length: 96 }).notNull(),
  rawTradeCount: integer("raw_trade_count").notNull(),
  uniqueEventCount: integer("unique_event_count").notNull(),
  uniqueClusterCount: integer("unique_cluster_count").notNull(),
  effectiveSampleSize: integer("effective_sample_size").notNull(),
  clusterMeanNetR: numeric("cluster_mean_net_r", { precision: 12, scale: 4 }).notNull(),
  ciLow: numeric("ci_low", { precision: 12, scale: 4 }).notNull(),
  ciHigh: numeric("ci_high", { precision: 12, scale: 4 }).notNull(),
  details: jsonb("details").$type<Record<string, unknown>>().notNull().default({}),
  createdAt: createdAt()
});

export const forwardShadowQualificationReports = pgTable("forward_shadow_qualification_reports", {
  id: uuid("id").defaultRandom().primaryKey(),
  reportKey: varchar("report_key", { length: 96 }).notNull().unique(),
  reportType: varchar("report_type", { length: 16 }).notNull(),
  periodStart: timestamp("period_start", { withTimezone: true }).notNull(),
  periodEnd: timestamp("period_end", { withTimezone: true }).notNull(),
  totalCandidates: integer("total_candidates").notNull(),
  activeEvaluations: integer("active_evaluations").notNull(),
  completedOutcomes: integer("completed_outcomes").notNull(),
  ambiguousOutcomes: integer("ambiguous_outcomes").notNull(),
  summary: jsonb("summary").$type<Record<string, unknown>>().notNull().default({}),
  createdAt: createdAt()
});

export const researchForwardExperiments = pgTable("research_forward_experiments", {
  id: uuid("id").defaultRandom().primaryKey(),
  experimentId: varchar("experiment_id", { length: 96 }).notNull().unique(),
  experimentVersion: varchar("experiment_version", { length: 32 }).notNull(),
  strategyReference: varchar("strategy_reference", { length: 128 }).notNull(),
  configurationHash: varchar("configuration_hash", { length: 64 }).notNull(),
  state: varchar("state", { length: 32 }).notNull().default("DRAFT"),
  startedAt: timestamp("started_at", { withTimezone: true }),
  pausedAt: timestamp("paused_at", { withTimezone: true }),
  lastIngestionAt: timestamp("last_ingestion_at", { withTimezone: true }),
  lastEvaluationAt: timestamp("last_evaluation_at", { withTimezone: true }),
  lastOutcomeAt: timestamp("last_outcome_at", { withTimezone: true }),
  lastReconciliationAt: timestamp("last_reconciliation_at", { withTimezone: true }),
  config: jsonb("config").$type<Record<string, unknown>>().notNull().default({}),
  checkpoint: jsonb("checkpoint").$type<Record<string, unknown>>().notNull().default({}),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  createdAt: createdAt()
});

export const researchForwardSignals = pgTable(
  "research_forward_signals",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    signalKey: varchar("signal_key", { length: 128 }).notNull().unique(),
    researchExperimentId: varchar("research_experiment_id", { length: 96 }).notNull(),
    configurationHash: varchar("configuration_hash", { length: 64 }).notNull(),
    datasetOrStreamIdentity: varchar("dataset_or_stream_identity", { length: 96 }).notNull(),
    instrument: varchar("instrument", { length: 24 }).notNull(),
    timeframe: varchar("timeframe", { length: 12 }).notNull(),
    eventId: varchar("event_id", { length: 128 }).notNull(),
    clusterId: varchar("cluster_id", { length: 128 }).notNull(),
    regimeSnapshotId: varchar("regime_snapshot_id", { length: 128 }).notNull(),
    transitionId: varchar("transition_id", { length: 128 }),
    evaluationTimestamp: timestamp("evaluation_timestamp", { withTimezone: true }).notNull(),
    candleOpenTimestamp: timestamp("candle_open_timestamp", { withTimezone: true }).notNull(),
    candleCloseTimestamp: timestamp("candle_close_timestamp", { withTimezone: true }).notNull(),
    ingestionTimestamp: timestamp("ingestion_timestamp", { withTimezone: true }).notNull(),
    processingTimestamp: timestamp("processing_timestamp", { withTimezone: true }).notNull(),
    dataQualityState: varchar("data_quality_state", { length: 24 }).notNull(),
    decision: varchar("decision", { length: 32 }).notNull(),
    rejectionReason: varchar("rejection_reason", { length: 96 }),
    riskAssessment: jsonb("risk_assessment").$type<Record<string, unknown>>().notNull().default({}),
    hypotheticalPositionSize: numeric("hypothetical_position_size", { precision: 18, scale: 6 }).notNull().default("0"),
    hypotheticalInitialRiskPct: numeric("hypothetical_initial_risk_pct", { precision: 10, scale: 4 }).notNull().default("0"),
    entryPrice: numeric("entry_price", { precision: 24, scale: 8 }).notNull(),
    stopLossPrice: numeric("stop_loss_price", { precision: 24, scale: 8 }).notNull(),
    targetPrice: numeric("target_price", { precision: 24, scale: 8 }).notNull(),
    costModel: varchar("cost_model", { length: 48 }).notNull(),
    outcomeStatus: varchar("outcome_status", { length: 32 }).notNull().default("PENDING_OUTCOME"),
    realizedNetR: numeric("realized_net_r", { precision: 12, scale: 4 }),
    outcomeResolutionTimestamp: timestamp("outcome_resolution_timestamp", { withTimezone: true }),
    reconciliationStatus: varchar("reconciliation_status", { length: 32 }).notNull().default("PENDING"),
    metadata: jsonb("metadata").$type<Record<string, unknown>>().notNull().default({}),
    createdAt: createdAt()
  },
  (t) => [
    index("rfs_exp_eval_idx").on(t.researchExperimentId, t.evaluationTimestamp),
    index("rfs_exp_outcome_idx").on(t.researchExperimentId, t.outcomeStatus)
  ]
);

export const researchForwardAuditLogs = pgTable(
  "research_forward_audit_logs",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    researchExperimentId: varchar("research_experiment_id", { length: 96 }).notNull(),
    eventType: varchar("event_type", { length: 48 }).notNull(),
    previousState: varchar("previous_state", { length: 32 }),
    newState: varchar("new_state", { length: 32 }),
    reason: text("reason").notNull(),
    details: jsonb("details").$type<Record<string, unknown>>().notNull().default({}),
    createdAt: createdAt()
  },
  (t) => [index("rfal_exp_created_idx").on(t.researchExperimentId, t.createdAt)]
);

export const researchForwardDailySnapshots = pgTable(
  "research_forward_daily_snapshots",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    researchExperimentId: varchar("research_experiment_id", { length: 96 })
      .notNull()
      .references(() => researchForwardExperiments.experimentId),
    snapshotDateUtc: varchar("snapshot_date_utc", { length: 10 }).notNull(),
    configurationHash: varchar("configuration_hash", { length: 64 }).notNull(),
    openPositions: integer("open_positions").notNull().default(0),
    closedTrades: integer("closed_trades").notNull().default(0),
    equity20bps: numeric("equity_20bps", { precision: 14, scale: 6 }).notNull().default("1.0"),
    equity30bps: numeric("equity_30bps", { precision: 14, scale: 6 }).notNull().default("1.0"),
    drawdown20bpsPct: numeric("drawdown_20bps_pct", { precision: 8, scale: 4 }).notNull().default("0.0"),
    drawdown30bpsPct: numeric("drawdown_30bps_pct", { precision: 8, scale: 4 }).notNull().default("0.0"),
    healthySymbols: integer("healthy_symbols").notNull().default(0),
    missingSymbols: jsonb("missing_symbols").$type<string[]>().notNull().default([]),
    metadata: jsonb("metadata").$type<Record<string, unknown>>().notNull().default({}),
    createdAt: createdAt()
  },
  (t) => [
    uniqueIndex("rfds_exp_date_uq").on(t.researchExperimentId, t.snapshotDateUtc),
    index("rfds_exp_created_idx").on(t.researchExperimentId, t.createdAt)
  ]
);

export const signalOutputRecords = pgTable(
  "signal_output_records",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    signalId: varchar("signal_id", { length: 64 }).notNull().unique(),
    symbol: varchar("symbol", { length: 32 }).notNull(),
    direction: varchar("direction", { length: 8 }).notNull(),
    timeframe: varchar("timeframe", { length: 8 }).notNull(),
    candleCloseTime: timestamp("candle_close_time", { withTimezone: true }).notNull(),
    strategyId: varchar("strategy_id", { length: 64 }).notNull(),
    strategyVersion: varchar("strategy_version", { length: 32 }).notNull(),
    strategyTier: varchar("strategy_tier", { length: 32 }).notNull(),
    specHash: varchar("spec_hash", { length: 64 }).notNull(),
    isSynthetic: boolean("is_synthetic").notNull().default(false),
    regime: varchar("regime", { length: 48 }).notNull(),
    entryPrice: numeric("entry_price", { precision: 28, scale: 12 }).notNull(),
    stopLoss: numeric("stop_loss", { precision: 28, scale: 12 }).notNull(),
    targets: jsonb("targets").$type<Array<{ label: string; price: number; rewardRisk: number; allocationPct: number }>>().notNull().default([]),
    rewardRisk: numeric("reward_risk", { precision: 12, scale: 4 }).notNull(),
    riskPctOfPrice: numeric("risk_pct_of_price", { precision: 10, scale: 4 }).notNull(),
    status: varchar("status", { length: 32 }).notNull().default("OPEN"),
    realizedNetR: numeric("realized_net_r", { precision: 12, scale: 4 }),
    telegramMessageId: varchar("telegram_message_id", { length: 128 }),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    dataFreshnessSeconds: integer("data_freshness_seconds").notNull().default(0),
    payload: jsonb("payload").$type<Record<string, unknown>>().notNull().default({}),
    createdAt: createdAt()
  },
  (t) => [
    index("sor_strategy_created_idx").on(t.strategyId, t.createdAt),
    index("sor_status_synth_idx").on(t.status, t.isSynthetic, t.createdAt)
  ]
);

export const signalGateRejections = pgTable(
  "signal_gate_rejections",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    signalId: varchar("signal_id", { length: 64 }).notNull(),
    strategyId: varchar("strategy_id", { length: 64 }).notNull(),
    symbol: varchar("symbol", { length: 32 }).notNull(),
    timeframe: varchar("timeframe", { length: 8 }).notNull(),
    direction: varchar("direction", { length: 8 }).notNull(),
    primaryReason: varchar("primary_reason", { length: 64 }).notNull(),
    reasonCodes: jsonb("reason_codes").$type<string[]>().notNull().default([]),
    isSynthetic: boolean("is_synthetic").notNull().default(false),
    details: jsonb("details").$type<Record<string, unknown>>().notNull().default({}),
    createdAt: createdAt()
  },
  (t) => [index("sgr_created_idx").on(t.createdAt)]
);

export const signalLifecycleEvents = pgTable(
  "signal_lifecycle_events",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    signalId: varchar("signal_id", { length: 64 }).notNull().references(() => signalOutputRecords.signalId, { onDelete: "cascade" }),
    eventType: varchar("event_type", { length: 32 }).notNull(),
    price: numeric("price", { precision: 28, scale: 12 }),
    realizedNetR: numeric("realized_net_r", { precision: 12, scale: 4 }),
    note: text("note"),
    telegramReplyMessageId: varchar("telegram_reply_message_id", { length: 128 }),
    createdAt: createdAt()
  },
  (t) => [index("sle_signal_created_idx").on(t.signalId, t.createdAt)]
);

export const notificationDeadLetters = pgTable(
  "notification_dead_letters",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    outboxId: uuid("outbox_id").notNull(),
    signalId: uuid("signal_id"),
    channel: varchar("channel", { length: 20 }).notNull().default("telegram"),
    destination: varchar("destination", { length: 128 }).notNull(),
    eventType: varchar("event_type", { length: 32 }).notNull(),
    eventKey: varchar("event_key", { length: 240 }),
    message: text("message"),
    attempts: integer("attempts").notNull().default(0),
    lastError: text("last_error"),
    metadata: jsonb("metadata").$type<Record<string, unknown>>().notNull().default({}),
    createdAt: createdAt()
  },
  (t) => [index("ndl_created_idx").on(t.createdAt)]
);

export const botRuntimeState = pgTable("bot_runtime_state", {
  key: varchar("key", { length: 64 }).primaryKey(),
  paused: boolean("paused").notNull().default(false),
  updatedBy: varchar("updated_by", { length: 64 }),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow()
});

export const researchMonitoringRuns = pgTable(
  "research_monitoring_runs",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    runKey: varchar("run_key", { length: 128 }).notNull().unique(),
    monitoringVersion: varchar("monitoring_version", { length: 32 }).notNull(),
    triggerSource: varchar("trigger_source", { length: 48 }).notNull(),
    overallStatus: varchar("overall_status", { length: 48 }).notNull(),
    experimentsChecked: integer("experiments_checked").notNull().default(0),
    healthyCount: integer("healthy_count").notNull().default(0),
    reviewRequiredCount: integer("review_required_count").notNull().default(0),
    summary: jsonb("summary").$type<Record<string, unknown>>().notNull().default({}),
    createdAt: createdAt()
  },
  (t) => [index("rmr_created_idx").on(t.createdAt)]
);

export const researchExperimentAssessments = pgTable(
  "research_experiment_assessments",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    runId: uuid("run_id")
      .notNull()
      .references(() => researchMonitoringRuns.id),
    experimentId: varchar("experiment_id", { length: 96 }).notNull(),
    registrationId: varchar("registration_id", { length: 96 }),
    expectedConfigHash: varchar("expected_config_hash", { length: 64 }).notNull(),
    observedConfigHash: varchar("observed_config_hash", { length: 64 }),
    experimentState: varchar("experiment_state", { length: 32 }).notNull(),
    operationalStatus: varchar("operational_status", { length: 48 }).notNull(),
    evidenceQualityStatus: varchar("evidence_quality_status", { length: 48 }).notNull(),
    uniqueObservationDays: integer("unique_observation_days").notNull().default(0),
    snapshotCount: integer("snapshot_count").notNull().default(0),
    acceptedSignals: integer("accepted_signals").notNull().default(0),
    rejectedSignals: integer("rejected_signals").notNull().default(0),
    resolvedOutcomes: integer("resolved_outcomes").notNull().default(0),
    unresolvedOutcomes: integer("unresolved_outcomes").notNull().default(0),
    dimensions: jsonb("dimensions").$type<Record<string, unknown>>().notNull().default({}),
    findings: jsonb("findings").$type<string[]>().notNull().default([]),
    warningCodes: jsonb("warning_codes").$type<string[]>().notNull().default([]),
    assessedAt: timestamp("assessed_at", { withTimezone: true }).defaultNow().notNull()
  },
  (t) => [
    uniqueIndex("rea_run_exp_uq").on(t.runId, t.experimentId),
    index("rea_exp_assessed_idx").on(t.experimentId, t.assessedAt)
  ]
);

export const researchMonitoringDailyReports = pgTable(
  "research_monitoring_daily_reports",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    reportDateUtc: varchar("report_date_utc", { length: 10 }).notNull().unique(),
    monitoringVersion: varchar("monitoring_version", { length: 32 }).notNull(),
    overallStatus: varchar("overall_status", { length: 48 }).notNull(),
    reportText: text("report_text").notNull(),
    reportPayload: jsonb("report_payload").$type<Record<string, unknown>>().notNull().default({}),
    createdAt: createdAt()
  },
  (t) => [index("rmdr_created_idx").on(t.createdAt)]
);
