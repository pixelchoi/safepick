# SafePick Architecture & Design

## Architecture

SafePick은 React 19 + TypeScript + Vite 프론트엔드와 Express + TypeScript 서버를 사용한다. `client/src/pages/Home.tsx`는 상품명·가격 입력, 분석 요청, 로딩·오류·히스토리·피드백·AI 분석 결과 상태를 관리한다. 결과 카드에는 서버가 반환한 Safe Score, 3~4개 핵심 설명 불릿, 조작 의심 비율, 장단점 근거, 조작 의심 리뷰, 최종 구매 가이드가 동적으로 표시되며 정적 샘플 분석 데이터는 사용하지 않는다.

`server/_core/index.ts`의 `POST /api/reviews/search` 라우트는 Firecrawl 검색만 제공하고, `POST /api/reviews/analyze` 라우트는 검색·AI 분석·분석 히스토리 저장을 순차적으로 오케스트레이션한다. `server/reviewSearch.ts`가 Firecrawl `v2/search` API를 호출해 `{ title, url, content }`로 정규화한다. 요청은 `{ query: "<상품명> 후기 OR 단점 OR 내돈내산", limit: 3, country: "KR", scrapeOptions: { formats: [{ type: "markdown" }] } }` 구조이며 응답의 `data.web` 배열을 우선 읽고 배열형 `data`도 호환한다.

`server/reviewAnalysis.ts`는 수집 페이지 본문을 페이지당 12,000자까지 잘라 내장 LLM `gpt-6.1-sol`에 전달한다. JSON Schema 응답은 요약, `summaryPoints`, 조작 의심 비율, 의심 리뷰, 치명적 단점 3개, 공통 장점 3개, 입력 가격 기반 `finalGuide`를 포함한다. AI가 반환한 `sourceId`는 서버가 실제 수집 페이지 배열에 다시 매핑하므로 브라우저에는 원문에 존재하는 URL만 전달된다. `Safe Score`는 서버에서 `100 - suspiciousPercentage`로 계산한다. 모델 프롬프트는 협찬·제품 제공·소정의 원고료·추상적 칭찬 반복·단점 없는 홍보성 문장을 의심 기준으로 명시하고, 원문 밖의 사실·인용·URL 생성을 금지한다.

`server/db.ts`는 Drizzle ORM과 관리형 MySQL/TiDB 호환 DB를 통해 다음 테이블을 사용한다.

- `users`: 기존 OAuth 사용자 테이블.
- `analysis_history`: 상품명, 가격, Safe Score, 의심 비율, 전체 결과 JSON, 분석 일시. 전체 수집 원문을 보존하므로 `resultJson`은 `MEDIUMTEXT`다.
- `feedback`: 상품명, 가격, 만족도, 상세 의견, 작성 일시.

히스토리 API는 `GET /api/reviews/history`로 최신 6건의 요약을 반환하고, `GET /api/reviews/history/:id`로 저장 JSON을 반환한다. 단건 조회는 Firecrawl이나 LLM을 호출하지 않는다. `POST /api/feedback`는 사용자 피드백을 저장한다. `POST /api/admin/auth`는 기본값 `1234` 또는 `SAFEPICK_ADMIN_PASSWORD`로 30분 메모리 세션 토큰을 발급하고, `GET /api/admin/feedback`는 토큰이 유효할 때 최신순 목록·전체 수·긍정 비율을 반환한다.

Firecrawl 키는 `server/_core/env.ts`의 `FIRECRAWL_API_KEY` getter를 통해 서버에서만 읽는다. 내장 LLM 호출도 서버의 `invokeLLM`을 통해 실행되며 자격증명은 클라이언트로 전달하지 않는다. 검색·분석·저장 오류는 안전한 한국어 메시지로 변환한다.

프론트엔드는 서버 API를 상대 경로로 호출하므로 Preview와 배포 환경에서 동일하게 동작한다. 서버와 관리형 DB 기능을 사용하므로 Webdev 설정에서 `server: true`, `database: true`를 사용하고 개발 명령은 `pnpm dev`로 전환한다.

## Design direction

### Design Movement

Editorial trust dashboard: 금융·리서치 도구의 신뢰감과 편집형 매거진의 읽기 흐름을 결합한 정보 중심 UI.

### Core Principles

1. **Evidence before decoration** — 점수와 인용구가 장식을 이긴다.
2. **Calm clarity** — 화이트 바탕과 네이비 타이포그래피로 불안을 낮춘다.
3. **Signal by color** — 초록은 반복되는 장점과 수집 성공, 빨강은 구매 전 확인할 위험과 오류로 제한한다.
4. **Progressive disclosure** — 첫 화면은 분석 행동에 집중하고, 실제 수집 원문은 토글로 접어 결과를 간결하게 유지한다.
5. **Traceable AI** — AI 요약의 각 근거는 실제 수집 페이지의 인용문과 클릭 가능한 URL로 추적 가능해야 한다.
6. **History without waste** — 사용자가 최근 분석 칩을 선택하면 저장 결과를 즉시 재사용하고, 최신 정보가 필요할 때만 재분석한다.

### Color Philosophy

진한 네이비는 광고성 문구와 대비되는 객관적 기준점이다. 세이지 계열의 초록은 검증된 긍정 신호와 실제 수집 완료를, 코랄 계열의 빨강은 주의가 필요한 패턴과 수집 오류를 표현한다. 배경은 순백이 아닌 차가운 아이보리로 두어 긴 체류에도 눈의 피로를 줄인다.

### Layout Paradigm

상단에는 브랜드 신호와 도구 목적을 놓고, 중앙 검색 모듈과 최근 분석 칩을 배치한 뒤 결과가 아래에서 리포트처럼 펼쳐진다. 결과는 Safe Score 요약 → AI 근거 장단점 → 조작 의심 리뷰 → 접이식 실제 웹 원문 → 최종 구매 가이드 → 피드백 순으로 세로 읽기 흐름을 만든다. `/admin`은 별도 인증 게이트와 요약 통계·최신순 표로 구성한다.

### Interaction Philosophy

입력은 간단하고 즉각적이어야 한다. 분석 버튼 클릭 뒤 결과 리포트를 먼저 펼치고, Firecrawl 수집과 AI 분석 상태를 분석 스탬프와 카드 안에서 명확히 보여준다. 히스토리 칩은 외부 API 없이 즉시 결과를 불러오며, 불러온 결과에는 작게 최신 재분석 버튼을 제공한다. 모든 외부 링크는 새 탭에서 열린다. AI의 조작 의심 분류는 확정 판정이 아니라 추가 확인이 필요한 신호임을 고지한다.

### Animation

페이지 진입 시 히어로는 500ms 동안 위로 12px 이동하며 나타난다. 결과는 `analysis-reveal`로 700ms 동안 노출되고, 내부 섹션은 100ms 간격의 delay를 갖는다. 움직임을 줄이는 환경에서는 애니메이션을 끈다.

### Typography System

본문은 시스템 산세리프를 사용하고, 헤드라인은 굵은 네이비와 촘촘한 행간으로 신뢰감을 준다. 숫자 지표는 tabular-nums로 정렬하며, 작은 라벨은 넓은 자간의 uppercase 스타일로 메타 정보를 구분한다.

### Brand Essence

소비자가 별점 너머의 신호를 읽도록 돕는 리뷰 신뢰도 브리핑 도구. 성격은 **분석적**, **차분한**, **정직한**.
