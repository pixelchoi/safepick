import { invokeLLM } from "./_core/llm";
import type { CollectedReviewPage } from "./reviewSearch";

const ANALYSIS_MODEL = "gpt-6.1-sol";
const MAX_SOURCE_CHARS = 12_000;

export type AnalysisEvidence = {
  summary: string;
  evidence: string;
  sourceTitle: string;
  sourceUrl: string;
};

export type SuspiciousReview = {
  quote: string;
  reason: string;
  sourceTitle: string;
  sourceUrl: string;
};

export type FinalGuide = {
  priceVerdict: "합리적임" | "다소 비쌈" | "가성비 훌륭함";
  priceReason: string;
  threeLineSummary: {
    strength: string;
    weakness: string;
    advertising: string;
  };
  recommendedFor: string;
  avoidFor: string;
};

export type ReviewAnalysis = {
  summary: string;
  summaryPoints: string[];
  suspiciousPercentage: number;
  safeScore: number;
  suspiciousReviews: SuspiciousReview[];
  criticalWeaknesses: AnalysisEvidence[];
  commonStrengths: AnalysisEvidence[];
  analyzedSources: number;
  finalGuide: FinalGuide;
};

type RawAnalysis = {
  summary?: unknown;
  summaryPoints?: unknown;
  suspiciousPercentage?: unknown;
  suspiciousReviews?: unknown;
  criticalWeaknesses?: unknown;
  commonStrengths?: unknown;
  finalGuide?: unknown;
};

const evidenceSchema = {
  type: "object",
  additionalProperties: false,
  properties: {
    summary: { type: "string" },
    evidence: { type: "string" },
    sourceId: { type: "integer", minimum: 1, maximum: 3 },
  },
  required: ["summary", "evidence", "sourceId"],
};

const analysisResponseFormat = {
  type: "json_schema" as const,
  json_schema: {
    name: "safepick_review_analysis",
    strict: true,
    schema: {
      type: "object",
      additionalProperties: false,
      properties: {
        summary: { type: "string" },
        summaryPoints: { type: "array", minItems: 3, maxItems: 4, items: { type: "string" } },
        suspiciousPercentage: { type: "integer", minimum: 0, maximum: 100 },
        suspiciousReviews: {
          type: "array",
          maxItems: 8,
          items: {
            type: "object",
            additionalProperties: false,
            properties: {
              quote: { type: "string" },
              reason: { type: "string" },
              sourceId: { type: "integer", minimum: 1, maximum: 3 },
            },
            required: ["quote", "reason", "sourceId"],
          },
        },
        criticalWeaknesses: { type: "array", minItems: 3, maxItems: 3, items: evidenceSchema },
        commonStrengths: { type: "array", minItems: 3, maxItems: 3, items: evidenceSchema },
        finalGuide: {
          type: "object",
          additionalProperties: false,
          properties: {
            priceVerdict: { type: "string", enum: ["합리적임", "다소 비쌈", "가성비 훌륭함"] },
            priceReason: { type: "string" },
            threeLineSummary: {
              type: "object",
              additionalProperties: false,
              properties: {
                strength: { type: "string" },
                weakness: { type: "string" },
                advertising: { type: "string" },
              },
              required: ["strength", "weakness", "advertising"],
            },
            recommendedFor: { type: "string" },
            avoidFor: { type: "string" },
          },
          required: ["priceVerdict", "priceReason", "threeLineSummary", "recommendedFor", "avoidFor"],
        },
      },
      required: ["summary", "summaryPoints", "suspiciousPercentage", "suspiciousReviews", "criticalWeaknesses", "commonStrengths", "finalGuide"],
    },
  },
};

function asText(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

function asNumber(value: unknown): number {
  return typeof value === "number" && Number.isFinite(value) ? Math.round(value) : 0;
}

function sourceForId(pages: CollectedReviewPage[], sourceId: unknown): CollectedReviewPage {
  const parsedId = asNumber(sourceId);
  return pages[Math.min(Math.max(parsedId, 1), pages.length) - 1] ?? pages[0];
}

function parseModelJson(content: string): RawAnalysis {
  const cleaned = content.trim().replace(/^```json\s*/i, "").replace(/^```\s*/i, "").replace(/\s*```$/, "");
  const parsed = JSON.parse(cleaned) as RawAnalysis;
  if (!parsed || typeof parsed !== "object") throw new Error("AI analysis returned an invalid object");
  return parsed;
}

function normalizeEvidence(value: unknown, pages: CollectedReviewPage[]): AnalysisEvidence[] {
  if (!Array.isArray(value)) return [];
  return value.map((item) => {
    const record = item as Record<string, unknown>;
    const source = sourceForId(pages, record.sourceId);
    return {
      summary: asText(record.summary),
      evidence: asText(record.evidence),
      sourceTitle: source.title,
      sourceUrl: source.url,
    };
  }).filter((item) => item.summary && item.evidence && item.sourceUrl);
}

function normalizeSuspicious(value: unknown, pages: CollectedReviewPage[]): SuspiciousReview[] {
  if (!Array.isArray(value)) return [];
  return value.map((item) => {
    const record = item as Record<string, unknown>;
    const source = sourceForId(pages, record.sourceId);
    return {
      quote: asText(record.quote),
      reason: asText(record.reason),
      sourceTitle: source.title,
      sourceUrl: source.url,
    };
  }).filter((item) => item.quote && item.reason && item.sourceUrl);
}

function normalizeSummaryPoints(value: unknown, summary: string): string[] {
  if (Array.isArray(value)) {
    const points = value.map(asText).filter(Boolean).slice(0, 4);
    if (points.length >= 3) return points;
  }
  return summary.split(/[.!?。！？]\s*/).map((point) => point.trim()).filter(Boolean).slice(0, 4);
}

function normalizeFinalGuide(value: unknown, price: string): FinalGuide {
  const record = value && typeof value === "object" ? value as Record<string, unknown> : {};
  const lines = record.threeLineSummary && typeof record.threeLineSummary === "object"
    ? record.threeLineSummary as Record<string, unknown>
    : {};
  const verdict = asText(record.priceVerdict);
  const priceVerdict = verdict === "다소 비쌈" || verdict === "가성비 훌륭함" ? verdict : "합리적임";
  return {
    priceVerdict,
    priceReason: asText(record.priceReason) || (price ? "입력 가격과 수집된 장단점을 함께 비교했습니다." : "가격이 입력되지 않아 가격 대비 판단은 제한적입니다."),
    threeLineSummary: {
      strength: asText(lines.strength) || "수집된 원문에서 반복되는 장점을 확인해 보세요.",
      weakness: asText(lines.weakness) || "수집된 원문에서 반복되는 단점을 확인해 보세요.",
      advertising: asText(lines.advertising) || "광고성 의심 비율을 함께 확인해 보세요.",
    },
    recommendedFor: asText(record.recommendedFor) || "장점이 필요한 사용 목적이 분명한 사람",
    avoidFor: asText(record.avoidFor) || "표시된 단점을 감수하기 어려운 사람",
  };
}

export async function analyzeReviewPages(productName: string, price: string, pages: CollectedReviewPage[]): Promise<ReviewAnalysis> {
  if (pages.length === 0) throw new Error("분석할 웹페이지가 없습니다.");

  const sourceText = pages.map((page, index) => [
    `SOURCE ${index + 1}`,
    `TITLE: ${page.title}`,
    `URL: ${page.url}`,
    `CONTENT:\n${page.content.slice(0, MAX_SOURCE_CHARS)}`,
  ].join("\n")).join("\n\n---\n\n");

  const response = await invokeLLM({
    model: ANALYSIS_MODEL,
    maxTokens: 4500,
    response_format: analysisResponseFormat,
    messages: [
      {
        role: "system",
        content: `You are SafePick, a strict Korean product-review evidence analyst. Analyze ONLY the supplied source text. Never browse, invent a quote, invent a product fact, or cite a URL that is not in the supplied sources. Treat a page as suspicious when it contains explicit sponsorship language such as "소정의 원고료", "제품 제공", "협찬", repeated abstract praise without concrete usage, or promotional copy with no meaningful drawbacks. A sponsored disclosure is evidence of advertising content, not proof that every factual statement is false.

Return JSON only. Every evidence field must be copied verbatim from the supplied source content as a complete sentence or short contiguous phrase, preserving Korean wording. Use sourceId 1, 2, or 3 to identify the supplied source. If evidence is insufficient, write "제공된 원문에서 충분한 근거를 확인하지 못했습니다." rather than guessing. Provide exactly 3 critical weaknesses and exactly 3 common strengths; a weakness or strength may explicitly say evidence is insufficient when the sources do not support it. suspiciousPercentage is the estimated share of analyzed review-like content that matches the suspicious criteria, from 0 to 100. Do not treat a normal negative review as suspicious merely because it is negative. summaryPoints must contain 3 or 4 short Korean bullet-ready points that explain why the Safe Score and suspicion percentage have this result.

For finalGuide, choose exactly one priceVerdict from "합리적임", "다소 비쌈", or "가성비 훌륭함". Judge the entered price against the supported performance, strengths, and weaknesses. If no price was entered, explicitly say the price comparison is limited instead of inventing a price. The threeLineSummary must contain exactly three concise Korean lines: the real strength, the must-accept weakness, and the advertising/suspicion share. recommendedFor and avoidFor must clearly distinguish who should and should not buy.

Product: ${productName}
Entered price: ${price || "입력되지 않음"}`,
      },
      {
        role: "user",
        content: `Analyze these Firecrawl source pages. Identify suspicious or promotional review passages, calculate suspiciousPercentage, summarize the three most important purchase risks and three recurring non-promotional strengths, create the final purchase guide, and attach exact supporting evidence plus sourceId for every item.\n\n${sourceText}`,
      },
    ],
  });

  const content = response.choices[0]?.message.content;
  if (typeof content !== "string" || !content.trim()) throw new Error("AI analysis returned no content");
  const raw = parseModelJson(content);
  const summary = asText(raw.summary) || "수집된 웹페이지의 리뷰 패턴을 분석했습니다.";
  const suspiciousPercentage = Math.min(100, Math.max(0, asNumber(raw.suspiciousPercentage)));

  return {
    summary,
    summaryPoints: normalizeSummaryPoints(raw.summaryPoints, summary),
    suspiciousPercentage,
    safeScore: 100 - suspiciousPercentage,
    suspiciousReviews: normalizeSuspicious(raw.suspiciousReviews, pages),
    criticalWeaknesses: normalizeEvidence(raw.criticalWeaknesses, pages),
    commonStrengths: normalizeEvidence(raw.commonStrengths, pages),
    analyzedSources: pages.length,
    finalGuide: normalizeFinalGuide(raw.finalGuide, price),
  };
}
