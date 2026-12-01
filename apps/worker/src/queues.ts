import { Queue } from "bullmq";
import { Redis } from "ioredis";

export const connection = new Redis(process.env.REDIS_URL ?? "redis://localhost:6379", { maxRetriesPerRequest: null });
connection.on("error", (err) => {
  console.error("Redis connection error", err instanceof Error ? err.message : String(err));
});

/** Fail-closed Redis authorization check for Telegram dispatch (bounded timeout, never hangs on offline queue). */
export async function readRedisTelegramAuthorization(timeoutMs = 2000): Promise<boolean> {
  if (connection.status !== "ready") {
    throw new Error(`Redis not ready (status=${connection.status})`);
  }
  const timer = new Promise<never>((_resolve, reject) => {
    setTimeout(() => reject(new Error("Redis auth check timeout")), timeoutMs).unref();
  });
  const pausedVal = await Promise.race([connection.get("telegram:signal_delivery:paused"), timer]);
  return pausedVal !== "true";
}

const defaultCoreJobOptions = {
  attempts: 3,
  backoff: { type: "exponential" as const, delay: 5000 },
  removeOnComplete: 100,
  removeOnFail: 500
};

const queueOptions = {
  connection,
  streams: { events: { maxLen: 1000 } },
  defaultJobOptions: defaultCoreJobOptions
} as const;

export const ingestionQueue = new Queue("market-ingestion", queueOptions);
export const scanQueue = new Queue("market-scan", queueOptions);
export const paperQueue = new Queue("paper-tracking", queueOptions);
export const backtestQueue = new Queue("backtests", queueOptions);
export const notificationQueue = new Queue("notification-delivery", queueOptions);
export const monitorQueue = new Queue("monitoring", queueOptions);
export const shadowQueue = new Queue("shadow-evaluation", {
  ...queueOptions,
  defaultJobOptions: {
    attempts: 3,
    backoff: { type: "exponential" as const, delay: 5000 },
    removeOnComplete: 100,
    removeOnFail: 500
  }
});

const intelligenceQueueOptions = {
  connection,
  streams: { events: { maxLen: 1000 } },
  defaultJobOptions: {
    attempts: 3,
    backoff: { type: "exponential" as const, delay: 2000 },
    removeOnComplete: 100,
    removeOnFail: 500
  }
};

export const newsIngestionQueue = new Queue("news-ingestion", intelligenceQueueOptions);
export const newsNormalizationQueue = new Queue("news-normalization", intelligenceQueueOptions);
export const newsAnalysisQueue = new Queue("news-analysis", intelligenceQueueOptions);
export const eventCalendarSyncQueue = new Queue("event-calendar-sync", intelligenceQueueOptions);
export const eventMonitoringQueue = new Queue("event-monitoring", intelligenceQueueOptions);
export const eventImpactAnalysisQueue = new Queue("event-impact-analysis", intelligenceQueueOptions);
export const eventTradingAnalysisQueue = new Queue("event-trading-analysis", intelligenceQueueOptions);
export const aiReasoningQueue = new Queue("ai-reasoning", intelligenceQueueOptions);
export const intelligenceReportingQueue = new Queue("intelligence-reporting", intelligenceQueueOptions);

export const ALL_INTELLIGENCE_QUEUES = [
  ["news-ingestion", newsIngestionQueue],
  ["news-normalization", newsNormalizationQueue],
  ["news-analysis", newsAnalysisQueue],
  ["event-calendar-sync", eventCalendarSyncQueue],
  ["event-monitoring", eventMonitoringQueue],
  ["event-impact-analysis", eventImpactAnalysisQueue],
  ["event-trading-analysis", eventTradingAnalysisQueue],
  ["ai-reasoning", aiReasoningQueue],
  ["intelligence-reporting", intelligenceReportingQueue]
] as const;
