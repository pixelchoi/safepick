import { useState } from "react";
import type { FormEvent } from "react";
import { AlertCircle, ArrowLeft, LockKeyhole, LogOut, MessageSquareText, ShieldCheck, ThumbsDown, ThumbsUp } from "lucide-react";

type FeedbackRow = {
  id: number;
  productName: string;
  price: string | null;
  satisfaction: "positive" | "negative";
  detail: string | null;
  createdAt: string;
};

type FeedbackResponse = {
  total: number;
  positive: number;
  positiveRate: number;
  items: FeedbackRow[];
  error?: string;
};

function formatDate(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat("ko-KR", { dateStyle: "medium", timeStyle: "short" }).format(date);
}

export default function Admin() {
  const [password, setPassword] = useState("");
  const [token, setToken] = useState("");
  const [feedback, setFeedback] = useState<FeedbackResponse | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState("");

  const loadFeedback = async (adminToken: string) => {
    const response = await fetch("/api/admin/feedback", { headers: { "x-safepick-admin-token": adminToken } });
    const payload = await response.json() as FeedbackResponse;
    if (!response.ok) throw new Error(payload.error || "피드백을 불러오지 못했습니다.");
    setFeedback(payload);
  };

  const handleLogin = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setIsLoading(true);
    setError("");
    try {
      const response = await fetch("/api/admin/auth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password }),
      });
      const payload = await response.json() as { token?: string; error?: string };
      if (!response.ok || !payload.token) throw new Error(payload.error || "관리자 인증에 실패했습니다.");
      setToken(payload.token);
      await loadFeedback(payload.token);
    } catch (loginError) {
      setError(loginError instanceof Error ? loginError.message : "관리자 인증에 실패했습니다.");
    } finally {
      setIsLoading(false);
    }
  };

  const logout = () => {
    setToken("");
    setPassword("");
    setFeedback(null);
    setError("");
  };

  return (
    <main className="admin-shell">
      <header className="admin-topbar page-container">
        <a className="brand" href="/" aria-label="SafePick 홈"><span className="brand-mark"><ShieldCheck size={19} strokeWidth={2.5} /></span><span className="brand-name">SafePick</span></a>
        <a className="back-home-link" href="/"><ArrowLeft size={14} /> 서비스로 돌아가기</a>
      </header>

      {!token ? (
        <section className="admin-login-card">
          <div className="admin-lock-icon"><LockKeyhole size={25} /></div>
          <span className="section-kicker">PRIVATE FEEDBACK CONSOLE</span>
          <h1>관리자 피드백 센터</h1>
          <p>사용자 피드백을 확인하려면 관리자 비밀번호를 입력하세요.</p>
          <form onSubmit={handleLogin}>
            <label className="field-label" htmlFor="admin-password">관리자 비밀번호</label>
            <input className="admin-password-input" id="admin-password" type="password" value={password} onChange={(event) => setPassword(event.target.value)} placeholder="비밀번호 입력" autoFocus />
            {error && <p className="admin-error"><AlertCircle size={14} />{error}</p>}
            <button className="admin-login-button" type="submit" disabled={isLoading}>{isLoading ? "확인 중..." : "피드백 보기"}</button>
          </form>
          <small>비밀번호는 서버의 <code>SAFEPICK_ADMIN_PASSWORD</code> 환경변수로 변경할 수 있습니다.</small>
        </section>
      ) : (
        <section className="admin-content page-container">
          <div className="admin-heading"><div><span className="section-kicker">PRIVATE FEEDBACK CONSOLE</span><h1>사용자 피드백</h1><p>최신 피드백부터 정리되어 있어요.</p></div><button className="admin-logout-button" type="button" onClick={logout}><LogOut size={14} /> 로그아웃</button></div>
          <div className="admin-stat-grid"><div className="admin-stat-card"><span>전체 피드백</span><strong>{feedback?.total ?? 0}</strong><small>누적 응답 수</small></div><div className="admin-stat-card positive"><span>긍정 비율</span><strong>{feedback?.positiveRate ?? 0}%</strong><small>👍 만족 응답 기준</small></div><div className="admin-stat-card"><span>긍정 응답</span><strong>{feedback?.positive ?? 0}</strong><small>도움이 됐어요</small></div></div>
          <div className="admin-table-card">
            <div className="admin-table-heading"><div><MessageSquareText size={17} /><strong>피드백 목록</strong></div><span>{feedback?.total ?? 0}건</span></div>
            {feedback?.items.length ? <div className="admin-table-scroll"><table className="feedback-table"><thead><tr><th>작성일시</th><th>검색한 상품명</th><th>입력 가격</th><th>만족도</th><th>피드백 상세 내용</th></tr></thead><tbody>{feedback.items.map((item) => <tr key={item.id}><td className="feedback-date">{formatDate(item.createdAt)}</td><td className="feedback-product">{item.productName}</td><td>{item.price || "-"}</td><td><span className={`feedback-badge ${item.satisfaction}`}>{item.satisfaction === "positive" ? <><ThumbsUp size={13} /> 👍</> : <><ThumbsDown size={13} /> 👎</>}</span></td><td className="feedback-detail">{item.detail || "상세 의견 없음"}</td></tr>)}</tbody></table></div> : <div className="admin-empty"><MessageSquareText size={20} /><strong>아직 피드백이 없습니다.</strong><span>메인 화면에서 사용자가 의견을 남기면 이곳에 표시됩니다.</span></div>}
          </div>
        </section>
      )}
    </main>
  );
}
