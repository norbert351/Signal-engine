import { EventEmitter } from "node:events";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const dbMocks = vi.hoisted(() => ({
  persistNormalizedNewsArticle: vi.fn(),
  persistNormalizedGlobalEvent: vi.fn(),
  persistEventSignal: vi.fn(),
  listEventStrategies: vi.fn(async () => [
    { key: "pre-event-positioning", version: 1, enabled: false, approved: false },
    { key: "post-event-momentum", version: 1, enabled: false, approved: false },
    { key: "post-event-reversal", version: 1, enabled: false, approved: false }
  ]),
  listNewsArticles: vi.fn(async () => []),
  listEconomicEvents: vi.fn(async () => []),
  loadKnowledgePackFromDb: vi.fn(async () => null),
  persistIntelligenceReportRecord: vi.fn(async (input: Record<string, unknown>) => ({ id: "rep-1", ...input }))
}));

vi.mock("@signal-engine/database", () => ({
  ...dbMocks,
  persistAiAnalysisRun: vi.fn(),
  updateEventSignalOutcome: vi.fn()
}));

vi.mock("@signal-engine/database/scanner-repository", () => ({
  enqueueNotification: vi.fn(),
  findInstrument: vi.fn(async () => undefined),
  readRecentCandles: vi.fn(async () => [])
}));

import {
  buildIntelligenceJobId,
  INTELLIGENCE_QUEUE_NAMES,
  resolveIntelligenceWorkerConfig,
  startIntelligenceWorkersIfEnabled
} from "./intelligence-worker.js";
import { resolveExpectedWorkerComponents } from "./healthcheck.js";
import { ALL_INTELLIGENCE_QUEUES } from "./queues.js";

class MockBullWorker extends EventEmitter {
  closed = false;
  constructor(
    public readonly queueName: string,
    public readonly processor: (job: { id?: string; name?: string; data?: Record<string, unknown> }) => Promise<unknown>,
    public readonly opts: unknown
  ) {
    super();
  }
  async close() {
    this.closed = true;
  }
}

describe("Intelligence worker integration (isolated)", () => {
  const originalEnv = { ...process.env };

  beforeEach(() => {
    process.env = { ...originalEnv };
    vi.clearAllMocks();
  });

  afterEach(() => {
    process.env = { ...originalEnv };
  });

  it("stays disabled by default and registers zero workers", async () => {
    expect(resolveIntelligenceWorkerConfig({})).toMatchObject({ enabled: false });
    expect(resolveIntelligenceWorkerConfig({ WORKER_ROLE: "all" })).toMatchObject({ enabled: false });
    expect(resolveIntelligenceWorkerConfig({ WORKER_ROLE: "intelligence", ENABLE_INTELLIGENCE_WORKER: "false" })).toMatchObject({
      enabled: false
    });

    const created: MockBullWorker[] = [];
    const handle = startIntelligenceWorkersIfEnabled({
      env: { WORKER_ROLE: "all" },
      createWorker: (q, p, o) => {
        const w = new MockBullWorker(q, p, o);
        created.push(w);
        return w as never;
      }
    });

    expect(handle.enabled).toBe(false);
    expect(handle.workers).toHaveLength(0);
    expect(created).toHaveLength(0);
    expect(resolveExpectedWorkerComponents("all", false)).not.toContain("worker:intelligence");
    await handle.close();
  });

  it("starts all 9 intelligence queues when explicitly enabled and shuts down gracefully", async () => {
    expect(resolveIntelligenceWorkerConfig({ ENABLE_INTELLIGENCE_WORKER: "true" })).toMatchObject({ enabled: true });
    expect(resolveIntelligenceWorkerConfig({ WORKER_ROLE: "intelligence" })).toMatchObject({ enabled: true });
    expect(resolveExpectedWorkerComponents("all", true)).toContain("worker:intelligence");
    expect(resolveExpectedWorkerComponents("intelligence", true)).toEqual(["worker:intelligence"]);

    const created: MockBullWorker[] = [];
    const handle = startIntelligenceWorkersIfEnabled({
      env: { WORKER_ROLE: "all", ENABLE_INTELLIGENCE_WORKER: "true" },
      createWorker: (q, p, o) => {
        const w = new MockBullWorker(q, p, o);
        created.push(w);
        return w as never;
      }
    });

    expect(handle.enabled).toBe(true);
    expect(handle.workers).toHaveLength(9);
    expect(handle.queues).toEqual(INTELLIGENCE_QUEUE_NAMES);
    expect(created.map((w) => w.queueName)).toEqual([
      "news-ingestion",
      "news-normalization",
      "news-analysis",
      "event-calendar-sync",
      "event-monitoring",
      "event-impact-analysis",
      "event-trading-analysis",
      "ai-reasoning",
      "intelligence-reporting"
    ]);

    await handle.close();
    expect(created.every((w) => w.closed)).toBe(true);
  });

  it("prevents duplicate jobs with deterministic jobIds and configures bounded retries", () => {
    const id1 = buildIntelligenceJobId("news-ingestion", "article:abc-123");
    const id2 = buildIntelligenceJobId("news-ingestion", "article:abc-123");
    expect(id1).toBe(id2);
    expect(id1).toBe("intel:news-ingestion:article_abc-123");

    for (const [, queue] of ALL_INTELLIGENCE_QUEUES) {
      expect(queue.opts.defaultJobOptions?.attempts).toBe(3);
      expect(queue.opts.defaultJobOptions?.backoff).toEqual({ type: "exponential", delay: 2000 });
    }
  });

  it("isolates job failures to the failing queue without crashing sibling workers", async () => {
    const failedEvents: string[] = [];
    const completedEvents: string[] = [];
    const created: MockBullWorker[] = [];

    const handle = startIntelligenceWorkersIfEnabled({
      env: { WORKER_ROLE: "intelligence" },
      createWorker: (q, p, o) => {
        const w = new MockBullWorker(q, p, o);
        created.push(w);
        return w as never;
      },
      onJobCompleted: (q) => completedEvents.push(q),
      onJobFailed: (q) => failedEvents.push(q)
    });

    dbMocks.persistNormalizedNewsArticle.mockRejectedValueOnce(new Error("transient DB error"));
    const newsWorker = created.find((w) => w.queueName === "news-ingestion")!;
    await expect(
      newsWorker.processor({
        id: "j1",
        name: "ingest",
        data: {
          items: [
            {
              sourceKey: "fed_rss",
              url: "https://example.com/1",
              title: "Fed statement",
              summary: "Summary",
              publishedAt: new Date("2026-11-22T00:00:00Z"),
              collectedAt: new Date("2026-11-22T00:01:00Z")
            }
          ]
        }
      })
    ).rejects.toThrow("transient DB error");
    newsWorker.emit("failed", { id: "j1", name: "ingest" }, new Error("transient DB error"));
    expect(failedEvents).toEqual(["news-ingestion"]);

    // Sibling intelligence-reporting worker continues working normally
    const reportWorker = created.find((w) => w.queueName === "intelligence-reporting")!;
    const res = await reportWorker.processor({ id: "j2", name: "report", data: {} });
    reportWorker.emit("completed", { id: "j2", name: "report" });
    expect(res).toMatchObject({ id: "rep-1" });
    expect(completedEvents).toEqual(["intelligence-reporting"]);

    await handle.close();
  });

  it("parses RSS and Atom feeds, rejects future-dated items, and isolates feed errors", async () => {
    const { fetchPublicNewsFeeds, parseFeedXml } = await import("./news-feeds.js");
    const now = Date.parse("2026-11-27T12:00:00Z");
    const rssXml = `<?xml version="1.0"?><rss><channel>
      <item><title>Fed Holds Rates Steady</title><link>https://www.federalreserve.gov/1</link><description>FOMC statement &amp; outlook</description><pubDate>Thu, 27 Nov 2026 10:00:00 GMT</pubDate><guid>fed-1</guid></item>
      <item><title>Future Spoof</title><link>https://www.federalreserve.gov/2</link><pubDate>Fri, 28 Nov 2026 10:00:00 GMT</pubDate></item>
    </channel></rss>`;
    const parsed = parseFeedXml(rssXml, "federal_reserve", now, 10);
    expect(parsed).toHaveLength(1);
    expect(parsed[0]).toMatchObject({
      sourceKey: "federal_reserve",
      externalId: "fed-1",
      title: "Fed Holds Rates Steady",
      summary: "FOMC statement & outlook"
    });

    const mockFetch = vi.fn(async (url: string | URL | Request) => {
      const u = String(url);
      if (u.includes("ok-atom")) {
        return new Response(
          `<feed><entry><title>SEC Release</title><link href="https://www.sec.gov/1"/><summary>Details</summary><published>2026-11-27T09:00:00Z</published><id>sec-1</id></entry></feed>`,
          { status: 200 }
        );
      }
      return new Response("down", { status: 503 });
    }) as unknown as typeof fetch;

    const result = await fetchPublicNewsFeeds({
      feeds: [
        { sourceKey: "sec_press", url: "https://example.com/ok-atom", format: "atom" },
        { sourceKey: "ecb", url: "https://example.com/fail", format: "rss" }
      ],
      customFetch: mockFetch,
      nowMs: now
    });
    expect(result.items).toHaveLength(1);
    expect(result.items[0]!.sourceKey).toBe("sec_press");
    expect(result.errors).toEqual([{ sourceKey: "ecb", error: "HTTP 503" }]);
  });

  it("aligns all DEFAULT_PUBLIC_NEWS_FEEDS sourceKeys with DEFAULT_NEWS_SOURCES", async () => {
    const { DEFAULT_NEWS_SOURCES } = await import("@signal-engine/core");
    const { DEFAULT_PUBLIC_NEWS_FEEDS } = await import("./news-feeds.js");
    const sourceMap = new Map(DEFAULT_NEWS_SOURCES.map((s) => [s.key, s]));
    expect(DEFAULT_PUBLIC_NEWS_FEEDS.length).toBeGreaterThanOrEqual(11);
    for (const feed of DEFAULT_PUBLIC_NEWS_FEEDS) {
      expect(sourceMap.has(feed.sourceKey)).toBe(true);
    }
    expect(sourceMap.get("federal_reserve_rss")?.credibilityScore).toBeGreaterThanOrEqual(97);
    expect(sourceMap.get("ecb_press_rss")?.credibilityScore).toBeGreaterThanOrEqual(97);
    expect(sourceMap.get("sec_press_rss")?.credibilityScore).toBeGreaterThanOrEqual(97);
  });
});
