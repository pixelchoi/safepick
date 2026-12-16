import { ENV } from "./_core/env";

const FIRECRAWL_SEARCH_URL = "https://api.firecrawl.dev/v2/search";
const REQUEST_TIMEOUT_MS = 40_000;

export type CollectedReviewPage = {
  title: string;
  url: string;
  content: string;
};

export type ReviewSearchResponse = {
  query: string;
  pages: CollectedReviewPage[];
};

export class ReviewSearchError extends Error {
  constructor(
    public readonly statusCode: number,
    message: string,
  ) {
    super(message);
    this.name = "ReviewSearchError";
  }
}

type FirecrawlSearchItem = {
  title?: unknown;
  url?: unknown;
  markdown?: unknown;
  description?: unknown;
};

type FirecrawlPayload = {
  success?: unknown;
  data?: unknown;
  error?: unknown;
};

function asRecord(value: unknown): Record<string, unknown> | null {
  return value !== null && typeof value === "object" ? value as Record<string, unknown> : null;
}

function asText(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

function extractSearchItems(payload: FirecrawlPayload): FirecrawlSearchItem[] {
  const data = asRecord(payload.data);
  if (data && Array.isArray(data.web)) return data.web as FirecrawlSearchItem[];
  if (Array.isArray(payload.data)) return payload.data as FirecrawlSearchItem[];
  return [];
}

export async function searchProductReviews(productName: string): Promise<ReviewSearchResponse> {
  const apiKey = ENV.firecrawlApiKey;
  if (!apiKey) {
    throw new ReviewSearchError(503, "FIRECRAWL_API_KEY가 아직 설정되지 않았습니다.");
  }

  const normalizedProduct = productName.trim();
  const query = `${normalizedProduct} 후기 OR 단점 OR 내돈내산`;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const response = await fetch(FIRECRAWL_SEARCH_URL, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        query,
        limit: 3,
        country: "KR",
        scrapeOptions: {
          formats: [{ type: "markdown" }],
        },
      }),
      signal: controller.signal,
    });

    const rawBody = await response.text();
    let payload: FirecrawlPayload = {};
    try {
      payload = JSON.parse(rawBody) as FirecrawlPayload;
    } catch {
      payload = {};
    }

    if (!response.ok || payload.success === false) {
      console.error("[Firecrawl] Search request failed", response.status, payload.error ?? "unknown error");
      throw new ReviewSearchError(502, "Firecrawl 검색 요청에 실패했습니다. 잠시 후 다시 시도해 주세요.");
    }

    const pages = extractSearchItems(payload)
      .map((item) => ({
        title: asText(item.title) || "제목 없는 페이지",
        url: asText(item.url),
        content: asText(item.markdown) || asText(item.description),
      }))
      .filter((page) => page.url);

    return { query, pages: pages.slice(0, 3) };
  } catch (error) {
    if (error instanceof ReviewSearchError) throw error;
    if (error instanceof Error && error.name === "AbortError") {
      throw new ReviewSearchError(504, "웹페이지 수집 시간이 초과되었습니다. 다시 시도해 주세요.");
    }
    console.error("[Firecrawl] Unexpected search error", error);
    throw new ReviewSearchError(502, "웹페이지를 수집하지 못했습니다. 잠시 후 다시 시도해 주세요.");
  } finally {
    clearTimeout(timeout);
  }
}
