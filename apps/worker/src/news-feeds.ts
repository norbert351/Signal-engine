import type { RawNewsArticleInput } from "@signal-engine/core";

export type PublicFeedDefinition = {
  sourceKey: string;
  url: string;
  format: "rss" | "atom";
};

export const DEFAULT_PUBLIC_NEWS_FEEDS: PublicFeedDefinition[] = [
  {
    sourceKey: "federal_reserve_rss",
    url: "https://www.federalreserve.gov/feeds/press_all.xml",
    format: "rss"
  },
  {
    sourceKey: "ecb_press_rss",
    url: "https://www.ecb.europa.eu/rss/press.html",
    format: "rss"
  },
  {
    sourceKey: "boe_press_rss",
    url: "https://www.bankofengland.co.uk/rss/news",
    format: "rss"
  },
  {
    sourceKey: "boj_press_rss",
    url: "https://www.boj.or.jp/en/rss/whatsnew.xml",
    format: "rss"
  },
  {
    sourceKey: "sec_press_rss",
    url: "https://www.sec.gov/news/pressreleases.rss",
    format: "rss"
  },
  {
    sourceKey: "binance_announcements",
    url: "https://www.binance.com/en/support/announcement/rss",
    format: "rss"
  },
  {
    sourceKey: "gdelt_doc_api",
    url: "https://api.gdeltproject.org/api/v2/doc/doc?query=(bitcoin%20OR%20forex%20OR%20federal%20reserve)&mode=ArtList&format=rss",
    format: "rss"
  },
  {
    sourceKey: "google_news_rss",
    url: "https://news.google.com/rss/search?q=crypto+OR+forex+OR+central+bank&hl=en-US&gl=US&ceid=US:en",
    format: "rss"
  },
  {
    sourceKey: "yahoo_finance_rss",
    url: "https://finance.yahoo.com/news/rssindex",
    format: "rss"
  },
  {
    sourceKey: "coindesk_rss",
    url: "https://www.coindesk.com/arc/outboundfeeds/rss/",
    format: "rss"
  },
  {
    sourceKey: "cointelegraph_rss",
    url: "https://cointelegraph.com/rss",
    format: "rss"
  }
];

function decodeXmlEntities(text: string): string {
  return text
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function extractTag(block: string, tagName: string): string | undefined {
  const regex = new RegExp(`<${tagName}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${tagName}>`, "i");
  const match = block.match(regex);
  return match ? decodeXmlEntities(match[1] ?? "") : undefined;
}

function extractAtomLink(block: string): string | undefined {
  const match = block.match(/<link[^>]+href=["']([^"']+)["'][^>]*>/i);
  return match?.[1]?.trim();
}

export function parseFeedXml(
  xml: string,
  sourceKey: string,
  nowMs = Date.now(),
  maxItems = 20
): RawNewsArticleInput[] {
  const items: RawNewsArticleInput[] = [];
  const itemMatches = xml.match(/<(?:item|entry)(?:\s[^>]*)?>[\s\S]*?<\/(?:item|entry)>/gi) ?? [];

  for (const block of itemMatches.slice(0, maxItems)) {
    const title = extractTag(block, "title");
    const link = extractTag(block, "link") || extractAtomLink(block);
    const summary =
      extractTag(block, "description") ??
      extractTag(block, "summary") ??
      extractTag(block, "content") ??
      "";
    const pubRaw =
      extractTag(block, "pubDate") ??
      extractTag(block, "published") ??
      extractTag(block, "updated") ??
      extractTag(block, "dc:date");
    const externalId = extractTag(block, "guid") ?? extractTag(block, "id");

    if (!title || !link || !pubRaw) continue;
    const publishedDate = new Date(pubRaw);
    if (!Number.isFinite(publishedDate.getTime())) continue;
    // Reject future-dated publication timestamps (> 5 min clock skew)
    if (publishedDate.getTime() > nowMs + 5 * 60_000) continue;

    items.push({
      sourceKey,
      ...(externalId ? { externalId } : {}),
      url: link,
      title,
      summary,
      publishedAt: publishedDate.toISOString(),
      collectedAt: new Date(nowMs).toISOString()
    });
  }

  return items;
}

export async function fetchPublicNewsFeeds(options: {
  feeds?: PublicFeedDefinition[];
  customFetch?: typeof fetch;
  timeoutMs?: number;
  maxItemsPerFeed?: number;
  nowMs?: number;
} = {}): Promise<{ items: RawNewsArticleInput[]; errors: Array<{ sourceKey: string; error: string }> }> {
  const feeds = options.feeds ?? DEFAULT_PUBLIC_NEWS_FEEDS;
  const fetchFn = options.customFetch ?? fetch;
  const timeoutMs = options.timeoutMs ?? 8000;
  const maxItems = options.maxItemsPerFeed ?? 15;
  const nowMs = options.nowMs ?? Date.now();

  const items: RawNewsArticleInput[] = [];
  const errors: Array<{ sourceKey: string; error: string }> = [];

  for (const feed of feeds) {
    try {
      const response = await fetchFn(feed.url, {
        headers: { accept: "application/rss+xml, application/atom+xml, application/xml, text/xml" },
        signal: AbortSignal.timeout(timeoutMs)
      });
      if (!response.ok) {
        errors.push({ sourceKey: feed.sourceKey, error: `HTTP ${response.status}` });
        continue;
      }
      const text = await response.text();
      items.push(...parseFeedXml(text, feed.sourceKey, nowMs, maxItems));
    } catch (error) {
      errors.push({
        sourceKey: feed.sourceKey,
        error: error instanceof Error ? error.message : String(error)
      });
    }
  }

  return { items, errors };
}
