import { afterEach, describe, expect, it, vi } from "vitest";
import { searchProductReviews } from "./reviewSearch";

describe("searchProductReviews", () => {
  const previousKey = process.env.FIRECRAWL_API_KEY;

  afterEach(() => {
    if (previousKey === undefined) delete process.env.FIRECRAWL_API_KEY;
    else process.env.FIRECRAWL_API_KEY = previousKey;
    vi.unstubAllGlobals();
  });

  it("builds the Korean review query and normalizes up to three markdown pages", async () => {
    process.env.FIRECRAWL_API_KEY = "test-firecrawl-key";
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({
      success: true,
      data: {
        web: [
          { title: "첫 번째 후기", url: "https://example.com/1", markdown: "첫 번째 본문" },
          { title: "두 번째 후기", url: "https://example.com/2", markdown: "두 번째 본문" },
          { title: "세 번째 후기", url: "https://example.com/3", markdown: "세 번째 본문" },
          { title: "네 번째 후기", url: "https://example.com/4", markdown: "네 번째 본문" },
        ],
      },
    }), { status: 200, headers: { "Content-Type": "application/json" } }));
    vi.stubGlobal("fetch", fetchMock);

    const result = await searchProductReviews("테스트 이어폰");
    const request = fetchMock.mock.calls[0]?.[1] as RequestInit;
    const body = JSON.parse(String(request.body)) as { query: string; limit: number; scrapeOptions: { formats: unknown[] } };

    expect(body.query).toBe("테스트 이어폰 후기 OR 단점 OR 내돈내산");
    expect(body.limit).toBe(3);
    expect(body.scrapeOptions.formats).toEqual([{ type: "markdown" }]);
    expect(result.pages).toHaveLength(3);
    expect(result.pages[0]).toEqual({ title: "첫 번째 후기", url: "https://example.com/1", content: "첫 번째 본문" });
  });
});
