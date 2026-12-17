import { useEffect, useState } from "react";
import type { FormEvent, ReactNode } from "react";
import {
  AlertTriangle,
  ArrowUpRight,
  BarChart3,
  BadgeCheck,
  Check,
  CheckCircle2,
  ChevronRight,
  CircleHelp,
  Clock3,
  ExternalLink,
  FileSearch,
  Flag,
  Globe2,
  Info,
  LineChart,
  LockKeyhole,
  MessageCircleWarning,
  RefreshCw,
  Search,
  Send,
  ShieldCheck,
  Tag,
  ThumbsDown,
  ThumbsUp,
  TrendingDown,
  UserRoundCheck,
  UserRoundX,
  X,
} from "lucide-react";

type CollectedPage = {
  title: string;
  url: string;
  content: string;
};

type AnalysisEvidence = {
  summary: string;
  evidence: string;
  sourceTitle: string;
  sourceUrl: string;
};

type SuspiciousReview = {
  quote: string;
  reason: string;
  sourceTitle: string;
  sourceUrl: string;
};

type FinalGuide = {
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

type ReviewAnalysis = {
  summary: string;
  summaryPoints?: string[];
  suspiciousPercentage: number;
  safeScore: number;
  suspiciousReviews: SuspiciousReview[];
  criticalWeaknesses: AnalysisEvidence[];
  commonStrengths: AnalysisEvidence[];
  analyzedSources: number;
  finalGuide?: FinalGuide;
};

type AnalyzeResponse = {
  query?: string;
  price?: string;
  pages?: CollectedPage[];
  analysis?: ReviewAnalysis;
  historyId?: number | null;
  error?: string;
};

type HistoryItem = {
  id: number;
  productName: string;
  price: string | null;
  safeScore: number;
  suspiciousPercentage: number;
  analyzedAt: string;
};

type HistoryDetailResponse = {
  productName: string;
  price?: string;
  result?: AnalyzeResponse;
  error?: string;
};

type Satisfaction = "positive" | "negative";

function EvidenceCard({
  tone,
  icon,
  label,
  title,
  items,
}: {
  tone: "risk" | "good";
  icon: ReactNode;
  label: string;
  title: string;
  items: AnalysisEvidence[];
}) {
  return (
    <article className={`evidence-card ${tone === "risk" ? "risk-card" : "good-card"} result-item delay-2`}>
      <div className="card-topline"><span className="card-icon">{icon}</span><span className="signal-label">{label}</span><span className="card-count">AI 근거 {items.length}개</span></div>
      <h3>{title}</h3>
      <div className="insight-list">
        {items.length === 0 && <p className="insight-empty">아직 AI 분석 결과를 받지 못했어요.</p>}
        {items.map((item, index) => (
          <div className="insight-item" key={`${item.sourceUrl}-${index}`}>
            <div className="insight-number">0{index + 1}</div>
            <div className="insight-body">
              <p className="card-summary">{item.summary}</p>
              <blockquote>“{item.evidence}”</blockquote>
              <div className="quote-meta"><span><span className={`avatar-dot ${tone === "good" ? "green" : ""}`}>{tone === "good" ? "AI" : "!"}</span>{item.sourceTitle}</span><a href={item.sourceUrl} target="_blank" rel="noreferrer">출처 보기 <ExternalLink size={12} /></a></div>
            </div>
          </div>
        ))}
      </div>
    </article>
  );
}

function formatPrice(price: string | null | undefined): string {
  if (!price) return "가격 미입력";
  return price.replace(/원/g, "").trim() + (price.includes("원") ? "" : "원");
}

export default function Home() {
  const [product, setProduct] = useState("");
  const [price, setPrice] = useState("");
  const [showResults, setShowResults] = useState(false);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [isHistoryLoading, setIsHistoryLoading] = useState(false);
  const [collectedPages, setCollectedPages] = useState<CollectedPage[]>([]);
  const [analysis, setAnalysis] = useState<ReviewAnalysis | null>(null);
  const [analysisError, setAnalysisError] = useState("");
  const [formError, setFormError] = useState("");
  const [recentHistory, setRecentHistory] = useState<HistoryItem[]>([]);
  const [loadedHistoryId, setLoadedHistoryId] = useState<number | null>(null);
  const [feedbackRating, setFeedbackRating] = useState<Satisfaction | "">("");
  const [feedbackDetail, setFeedbackDetail] = useState("");
  const [feedbackStatus, setFeedbackStatus] = useState("");
  const [feedbackError, setFeedbackError] = useState("");

  const loadRecentHistory = async () => {
    try {
      const response = await fetch("/api/reviews/history");
      if (!response.ok) return;
      const payload = await response.json() as { items?: HistoryItem[] };
      setRecentHistory(payload.items ?? []);
    } catch {
      // 히스토리는 보조 기능이므로 메인 분석을 막지 않습니다.
    }
  };

  useEffect(() => {
    void loadRecentHistory();
  }, []);

  const resetFeedback = () => {
    setFeedbackRating("");
    setFeedbackDetail("");
    setFeedbackStatus("");
    setFeedbackError("");
  };

  const runAnalysis = async (requestedProduct: string, requestedPrice: string) => {
    setFormError("");
    setIsAnalyzing(true);
    setShowResults(true);
    setCollectedPages([]);
    setAnalysis(null);
    setAnalysisError("");
    setLoadedHistoryId(null);
    resetFeedback();

    try {
      const [response] = await Promise.all([
        fetch("/api/reviews/analyze", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ productName: requestedProduct, price: requestedPrice }),
        }),
        new Promise((resolve) => window.setTimeout(resolve, 650)),
      ]);
      const payload = await response.json() as AnalyzeResponse;
      if (!response.ok) throw new Error(payload.error || "AI 분석에 실패했습니다.");
      setCollectedPages(payload.pages ?? []);
      setAnalysis(payload.analysis ?? null);
      await loadRecentHistory();
    } catch (error) {
      setAnalysisError(error instanceof Error ? error.message : "AI 분석에 실패했습니다.");
    } finally {
      setIsAnalyzing(false);
    }
  };

  const handleAnalyze = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const requestedProduct = product.trim();
    if (!requestedProduct) {
      setFormError("분석할 상품명을 입력해 주세요.");
      return;
    }
    await runAnalysis(requestedProduct, price.trim());
  };

  const handleHistoryClick = async (item: HistoryItem) => {
    setIsHistoryLoading(true);
    setAnalysisError("");
    try {
      const response = await fetch(`/api/reviews/history/${item.id}`);
      const payload = await response.json() as HistoryDetailResponse;
      if (!response.ok || !payload.result) throw new Error(payload.error || "저장된 분석을 불러오지 못했습니다.");
      setProduct(payload.productName);
      setPrice(payload.price ?? "");
      setCollectedPages(payload.result.pages ?? []);
      setAnalysis(payload.result.analysis ?? null);
      setShowResults(true);
      setLoadedHistoryId(item.id);
      resetFeedback();
      window.setTimeout(() => document.querySelector(".results-section")?.scrollIntoView({ behavior: "smooth", block: "start" }), 40);
    } catch (error) {
      setAnalysisError(error instanceof Error ? error.message : "저장된 분석을 불러오지 못했습니다.");
    } finally {
      setIsHistoryLoading(false);
    }
  };

  const handleFeedbackSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!feedbackRating) {
      setFeedbackError("만족도를 먼저 선택해 주세요.");
      return;
    }
    try {
      const response = await fetch("/api/feedback", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ productName: product.trim(), price: price.trim(), satisfaction: feedbackRating, detail: feedbackDetail.trim() }),
      });
      const payload = await response.json() as { error?: string };
      if (!response.ok) throw new Error(payload.error || "피드백 저장에 실패했습니다.");
      setFeedbackStatus("소중한 의견이 저장되었습니다. 고마워요!");
      setFeedbackError("");
    } catch (error) {
      setFeedbackError(error instanceof Error ? error.message : "피드백 저장에 실패했습니다.");
    }
  };

  const displayProduct = product.trim();
  const displayPrice = price.trim();
  const safeScore = analysis?.safeScore;
  const suspicion = analysis?.suspiciousPercentage;
  const summaryPoints = analysis?.summaryPoints?.length ? analysis.summaryPoints : analysis ? [analysis.summary] : [];

  return (
    <main className="site-shell">
      <div className="ambient-glow ambient-glow-left" aria-hidden="true" />
      <div className="ambient-glow ambient-glow-right" aria-hidden="true" />

      <header className="topbar page-container">
        <a className="brand" href="#top" aria-label="SafePick 홈">
          <span className="brand-mark" aria-hidden="true"><ShieldCheck size={19} strokeWidth={2.5} /></span>
          <span className="brand-name">SafePick</span>
        </a>
        <div className="topbar-note"><span className="live-dot" aria-hidden="true" /><span>리뷰 신뢰도 베타</span></div>
      </header>

      <section className="hero page-container" id="top">
        <div className="hero-copy">
          <div className="eyebrow"><span className="eyebrow-line" /> CONSUMER INTELLIGENCE</div>
          <h1>평점보다 먼저,<br /><em>리뷰의 패턴</em>을 확인하세요.</h1>
          <p className="hero-description">광고와 별점에 속지 않는 진짜 리뷰 분석기.<br className="desktop-break" />{" "}흩어진 리뷰 속 구매 전 확인해야 할 신호를 찾아드려요.</p>
          <div className="hero-proof">
            <div className="proof-item"><CheckCircle2 size={15} /><span>반복 패턴 탐지</span></div>
            <div className="proof-item"><CheckCircle2 size={15} /><span>장단점 요약</span></div>
            <div className="proof-item"><CheckCircle2 size={15} /><span>실제 웹 수집</span></div>
          </div>
        </div>

        <div className="search-card-wrap">
          <div className="search-card-label"><FileSearch size={15} /> 지금 바로 확인해보세요</div>
          <form className="search-card" onSubmit={handleAnalyze}>
            <div className="search-card-heading">
              <div><span className="section-kicker">PRODUCT REVIEW SCAN</span><h2>어떤 상품을<br />살펴볼까요?</h2></div>
              <span className="demo-badge"><Globe2 size={12} /> LIVE SEARCH</span>
            </div>

            <label className="field-label" htmlFor="product-name">상품명</label>
            <div className={`input-wrap ${formError ? "input-error-state" : ""}`}>
              <Search size={17} aria-hidden="true" />
              <input id="product-name" value={product} onChange={(event) => { setProduct(event.target.value); setFormError(""); }} placeholder="예: 무선 이어폰, 로봇청소기" />
              {product && <button type="button" className="clear-button" onClick={() => setProduct("")} aria-label="상품명 지우기"><X size={14} /></button>}
            </div>
            {formError && <p className="input-error"><AlertTriangle size={13} />{formError}</p>}

            <label className="field-label" htmlFor="product-price">판매 가격 <span>(선택)</span></label>
            <div className="input-wrap"><Tag size={17} aria-hidden="true" /><input id="product-price" value={price} onChange={(event) => setPrice(event.target.value)} placeholder="예: 789,000원" inputMode="numeric" /></div>

            <button className="analyze-button" type="submit" disabled={isAnalyzing || isHistoryLoading}>
              {isAnalyzing ? <><span className="button-spinner" /> Firecrawl + AI 분석 중...</> : <>분석하기 <ArrowUpRight size={18} /></>}
            </button>
            <p className="form-note"><Info size={13} /> 실제 웹 원문과 입력 가격을 AI가 함께 분석해요.</p>
          </form>
        </div>
      </section>

      {recentHistory.length > 0 && (
        <section className="history-section page-container" aria-label="최근 분석된 상품">
          <div className="history-heading"><div><span className="section-kicker"><Clock3 size={13} /> RECENT ANALYSIS</span><h2>최근 분석된 상품</h2></div><span>최대 6개 · 클릭하면 즉시 불러오기</span></div>
          <div className="history-chips">
            {recentHistory.map((item) => <button className="history-chip" type="button" key={item.id} onClick={() => void handleHistoryClick(item)} disabled={isHistoryLoading}><span className="history-chip-name">{item.productName}</span><span className="history-chip-price">{formatPrice(item.price)}</span><strong>{item.safeScore}</strong></button>)}
          </div>
        </section>
      )}

      {!showResults && (
        <section className="empty-state page-container" aria-label="분석 안내">
          <div className="empty-state-icon"><BarChart3 size={21} /></div>
          <div><strong>상품을 입력하면 AI 분석 리포트가 이곳에 표시됩니다.</strong><span>리뷰의 양보다, 반복되는 신호를 먼저 볼 수 있어요.</span></div>
          <ChevronRight className="empty-arrow" size={19} />
        </section>
      )}

      {showResults && (
        <section className="results-section page-container" aria-live="polite">
          <div className="results-header">
            <div>
              <div className="eyebrow"><span className="eyebrow-line" /> ANALYSIS REPORT · AI EVIDENCE</div>
              <h2><span>{displayProduct}</span> AI 리뷰 분석 결과</h2>
              <p>{displayPrice ? <>입력 가격 <b>{displayPrice.replace(/원/g, "")}원</b> 기준 · </> : null}{isAnalyzing ? "Firecrawl 원문을 읽고 있습니다." : analysis ? `${analysis.analyzedSources}개 웹페이지 분석 완료` : "분석 결과를 준비하지 못했습니다."}</p>
            </div>
            <div className="results-header-actions">
              {loadedHistoryId && !isAnalyzing && <button className="reanalyze-button" type="button" onClick={() => void runAnalysis(displayProduct, displayPrice)}><RefreshCw size={12} /> 최신 정보로 재분석하기</button>}
              <div className={`analysis-stamp ${analysisError ? "analysis-stamp-error" : ""}`}>{analysisError ? <><AlertTriangle size={14} /> 분석 오류</> : isAnalyzing ? <><span className="button-spinner navy-spinner" /> AI 분석 중</> : <><Check size={14} /> AI 분석 완료</>}</div>
            </div>
          </div>

          {analysisError && <div className="analysis-error-banner"><AlertTriangle size={17} /><div><strong>AI 분석을 완료하지 못했어요.</strong><span>{analysisError}</span></div></div>}

          <div className="score-overview result-item delay-1">
            <div className="score-main">
              <div className="score-ring" style={{ background: safeScore === undefined ? "#e8eef2" : `conic-gradient(var(--green) 0 ${safeScore * 3.6}deg, #e8eef2 ${safeScore * 3.6}deg 360deg)` }} aria-label={safeScore === undefined ? "분석 중" : `Safe Score ${safeScore}점`}>
                <div className="score-ring-inner"><strong>{safeScore ?? "—"}</strong>{safeScore !== undefined && <span>/ 100</span>}</div>
              </div>
              <div className="score-copy"><span className="section-kicker">SAFE SCORE</span><h3>{isAnalyzing ? <>원문을<br />읽는 중이에요.</> : analysis ? <>실제 근거를<br />대조했어요.</> : <>분석 결과를<br />확인해보세요.</>}</h3>{isAnalyzing ? <p>Firecrawl로 수집한 원문을 AI가 교차 분석하고 있어요.</p> : analysis ? <ul className="score-bullets">{summaryPoints.map((point, index) => <li key={`${point}-${index}`}>{point}</li>)}</ul> : <p>분석을 시작하면 Safe Score 산정 근거를 보여드려요.</p>}</div>
            </div>
            <div className="score-divider" />
            <div className="suspicion-stat"><span className="stat-icon red"><MessageCircleWarning size={18} /></span><div><span className="section-kicker">SUSPICIOUS CONTENT</span><strong>{suspicion === undefined ? "—" : `${suspicion}%`}</strong><p>조작·광고성 의심 비율</p></div><div className="mini-bar"><span style={{ width: `${suspicion ?? 0}%` }} /></div></div>
            <div className="score-divider desktop-only" />
            <div className="review-count-stat"><span className="stat-icon navy"><LineChart size={18} /></span><div><span className="section-kicker">ANALYZED SOURCES</span><strong>{analysis?.analyzedSources ?? "—"}</strong><p>AI가 대조한 웹페이지</p></div></div>
          </div>

          <div className="evidence-grid">
            <EvidenceCard tone="risk" icon={<AlertTriangle size={18} />} label="AI가 찾은 주의 신호" title="치명적 단점 3가지" items={analysis?.criticalWeaknesses ?? []} />
            <EvidenceCard tone="good" icon={<ThumbsUp size={18} />} label="AI가 찾은 긍정 신호" title="공통 장점 3가지" items={analysis?.commonStrengths ?? []} />
          </div>

          <article className="suspicious-card result-item delay-4">
            <div className="suspicious-heading"><div><div className="card-topline"><span className="card-icon neutral"><Flag size={17} /></span><span className="signal-label">AI PATTERN REVIEW</span></div><h3>조작이 의심되는 리뷰</h3><p>협찬·제품 제공 문구, 추상적인 칭찬 반복, 단점이 전혀 없는 홍보성 문장을 AI가 분류했어요.</p></div><button className="help-button" type="button" title="조작 의심 기준"><CircleHelp size={19} /></button></div>
            <div className="suspicious-list">
              {!isAnalyzing && analysis?.suspiciousReviews.length === 0 && <div className="collection-empty"><CheckCircle2 size={16} /> 조작·광고성 의심으로 분류된 원문이 없습니다.</div>}
              {analysis?.suspiciousReviews.map((review, index) => <div className="suspicious-row" key={`${review.sourceUrl}-${index}`}><div className="review-rating"><span className="rating-stars">AI</span><span>의심 {index + 1}</span></div><div className="review-content"><p>“{review.quote}”</p><span>{review.sourceTitle}</span></div><div className="review-reason"><TrendingDown size={15} /><span>{review.reason} · <a href={review.sourceUrl} target="_blank" rel="noreferrer">원문 <ExternalLink size={11} /></a></span></div></div>)}
              {isAnalyzing && <div className="collection-loading"><span className="button-spinner navy-spinner" /> 원문별 광고성 패턴을 분류하는 중입니다...</div>}
            </div>
            <div className="suspicious-footer"><Info size={14} /> AI 분류는 확정된 조작 판정이 아니라, 원문에서 추가 확인이 필요한 신호입니다.</div>
          </article>

          <details className="collected-data-card result-item delay-5">
            <summary className="collected-summary"><div className="collected-heading"><div><div className="card-topline"><span className="card-icon collected-icon"><Globe2 size={17} /></span><span className="signal-label">FIRECRAWL SEARCH</span><span className="collection-live"><span className="live-dot" /> COLLECTED</span></div><h3>수집된 실제 웹 데이터 확인</h3><p>AI 분석에 사용된 원문을 확인할 수 있어요. 클릭하면 최대 3개 페이지의 제목·URL·본문 300자를 펼칩니다.</p></div><span className="collected-count">{collectedPages.length}/3 페이지</span></div></summary>
            <div className="collected-content">
              {isAnalyzing && <div className="collection-loading"><span className="button-spinner navy-spinner" /> Firecrawl로 실제 웹페이지를 수집하는 중입니다...</div>}
              {!isAnalyzing && analysisError && <div className="collection-error"><AlertTriangle size={17} /><div><strong>원문을 분석하지 못했어요.</strong><span>{analysisError}</span></div></div>}
              {!isAnalyzing && !analysisError && collectedPages.map((page, index) => <article className="collected-page" key={`${page.url}-${index}`}><div className="collected-page-top"><span className="page-number">0{index + 1}</span><div className="collected-page-title"><h4>{page.title}</h4><a href={page.url} target="_blank" rel="noreferrer">{page.url} <ExternalLink size={12} /></a></div></div><p className="collected-excerpt">{page.content.slice(0, 300) || "본문 텍스트가 제공되지 않은 페이지입니다."}{page.content.length > 300 && "…"}</p><span className="excerpt-meta">본문 앞 300자 표시 · AI 분석 원문</span></article>)}
            </div>
          </details>

          {analysis?.finalGuide && <article className="final-guide-card result-item delay-5">
            <div className="final-guide-heading"><div><div className="card-topline"><span className="card-icon final-guide-icon"><BadgeCheck size={17} /></span><span className="signal-label">SAFEPICK DECISION BRIEF</span></div><h3>SafePick 최종 요약 및 구매 가이드</h3><p>수집된 실제 후기와 입력 가격을 함께 고려한 최종 결론입니다.</p></div><span className={`verdict-pill verdict-${analysis.finalGuide.priceVerdict === "다소 비쌈" ? "high" : analysis.finalGuide.priceVerdict === "가성비 훌륭함" ? "great" : "fair"}`}>{analysis.finalGuide.priceVerdict}</span></div>
            <div className="value-judgement"><span className="section-kicker">PRICE · VALUE JUDGEMENT</span><strong>{analysis.finalGuide.priceVerdict}</strong><p>{analysis.finalGuide.priceReason}</p></div>
            <div className="three-line-summary"><div><span>진짜 장점</span><p>{analysis.finalGuide.threeLineSummary.strength}</p></div><div><span>감수할 단점</span><p>{analysis.finalGuide.threeLineSummary.weakness}</p></div><div><span>광고성 리뷰 비중</span><p>{analysis.finalGuide.threeLineSummary.advertising}</p></div></div>
            <div className="audience-grid"><div className="audience-item recommend"><UserRoundCheck size={17} /><div><strong>추천 대상</strong><p>{analysis.finalGuide.recommendedFor}</p></div></div><div className="audience-item avoid"><UserRoundX size={17} /><div><strong>비추천 대상</strong><p>{analysis.finalGuide.avoidFor}</p></div></div></div>
          </article>}

          {analysis && <form className="feedback-card result-item delay-5" onSubmit={handleFeedbackSubmit}>
            <div><div className="card-topline"><span className="card-icon feedback-icon"><MessageCircleWarning size={17} /></span><span className="signal-label">YOUR FEEDBACK</span></div><h3>이 분석이 도움이 되었나요?</h3><p>SafePick을 더 정확하게 만드는 데 의견을 남겨주세요.</p></div>
            <div className="feedback-actions"><button className={`feedback-choice ${feedbackRating === "positive" ? "selected positive" : ""}`} type="button" onClick={() => { setFeedbackRating("positive"); setFeedbackError(""); }}><ThumbsUp size={16} /> 도움이 됐어요</button><button className={`feedback-choice ${feedbackRating === "negative" ? "selected negative" : ""}`} type="button" onClick={() => { setFeedbackRating("negative"); setFeedbackError(""); }}><ThumbsDown size={16} /> 아쉬워요</button></div>
            <textarea value={feedbackDetail} onChange={(event) => setFeedbackDetail(event.target.value)} placeholder="어떤 점이 좋았거나 아쉬웠는지 알려주세요 (선택)" rows={3} />
            <div className="feedback-submit-row"><span>{feedbackError || feedbackStatus || ""}</span><button className="feedback-submit" type="submit" disabled={Boolean(feedbackStatus)}><Send size={14} /> 의견 보내기</button></div>
          </form>}

          <div className="report-footer"><span><ShieldCheck size={15} /> SafePick AI 분석 기준</span><span>모든 요약은 수집된 원문 근거를 연결합니다</span></div>
        </section>
      )}

      <footer className="site-footer page-container"><span>© 2024 SafePick</span><span>합리적인 소비를 위한 리뷰 리터러시</span><a className="admin-link" href="/admin"><LockKeyhole size={12} /> 관리자</a></footer>
    </main>
  );
}
