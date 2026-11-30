import type { ChapterMeta, Title } from "./kit";

// Every sentence here comes from the team docs (README, ROADMAP, docs/problem.md,
// docs/architecture.md, docs/TEAM-SETUP.md) or the reused artifact "RAG 답변·평가 흐름".
// Examples (questions, chunk ids, ranks) are hypothetical and marked so on screen.

export type RoleRows = Array<[string, string]>;
export type Chapter = {
  meta: ChapterMeta;
  card: { title: Title; chips: string[] };
  role?: { name: string; rows: RoleRows; source: string };
};

const ALL = ["전원"];

export const CH: Record<string, Chapter> = {
  intro: {
    meta: { no: "00", eyebrow: "INTRO", owners: ALL },
    card: {
      title: { pre: "공식 문서에 ", accent: "근거", post: "해서 답하는 분리배출 RAG" },
      chips: ["서대문구 · 송파구", "근거와 출처 안내", "모르면 정보 부족 안내"],
    },
  },
  map: {
    meta: { no: "01", eyebrow: "THE BIG PICTURE", owners: ALL },
    card: {
      title: { pre: "질문 하나가 지나는 길, ", accent: "전체 지도" },
      chips: ["공통 RAG 함수", "문서 경로 · 장소 경로", "담당 5명"],
    },
  },
  data: {
    meta: { no: "02", eyebrow: "DATA PREPARATION", owners: ["이정은", "양석호"] },
    card: {
      title: { pre: "조건을 지키며 자르는 일, ", accent: "청킹" },
      chips: ["출처·조건 태그", "같은 본문, 다른 출처", "버전 기록"],
    },
    role: {
      name: "자료 준비",
      source: "ROADMAP.md 업무 분담 · docs/TEAM-SETUP.md 공동 입출력 · docs/problem.md",
      rows: [
        ["받는 것", "분리의 정석 공통 품목 안내, 자치구 공식 원문, getSpot 장소 자료"],
        ["넘기는 것", "식별자·본문·원문 위치·출처·적용 지역과 조건·버전이 붙은 청크와 색인"],
        ["지킬 경계", "같은 본문도 출처·지역 조건이 다르면 연결을 보존하고, 표·각주·예외를 남긴다"],
        ["관련 지표", "Hit@5 · 청킹이 바뀌면 허용 근거 매핑을 다시 맞춘다"],
      ],
    },
  },
  query: {
    meta: { no: "03", eyebrow: "QUERY & REGION", owners: ["이정은", "이명지"] },
    card: {
      title: { pre: "원래 질문을 지키며 다듬는 일, ", accent: "질문 정제" },
      chips: ["원질문 보존", "실패 시 원질문", "동 이름 → 구"],
    },
    role: {
      name: "질문 정제와 지역 해석",
      source: "docs/problem.md 질문의 기준 · docs/TEAM-SETUP.md 질문, 지역과 답변",
      rows: [
        ["받는 것", "원질문과 사용자 조건(선택한 구, 동 이름), 별칭 사전"],
        ["넘기는 것", "원질문 · 해석한 지역 · 변환 질의 · 변환 상태"],
        ["지킬 경계", "변환 실패 시 원질문으로 검색, 모호하거나 충돌하는 동 이름은 임의로 확정하지 않는다"],
        ["관련 지표", "C + 질문 다듬기 20건으로 ON/OFF 비교 · 지역 인식은 별도 기능 사례로 검증"],
      ],
    },
  },
  search: {
    meta: { no: "04", eyebrow: "RETRIEVAL A/B/C", owners: ["이명지"] },
    card: {
      title: { pre: "지역을 먼저 거르고 찾는 일, ", accent: "A/B/C 검색" },
      chips: ["지역 제한은 A부터", "Vector · BM25 · 재정렬", "Hit@5"],
    },
    role: {
      name: "검색",
      source: "docs/problem.md 지표 · docs/TEAM-SETUP.md 공동 입출력",
      rows: [
        ["받는 것", "원질문 또는 변환 질의, 해석한 지역"],
        ["넘기는 것", "후보 식별자 · 본문 · 출처와 조건 · 단계별 점수와 순위 (장소 결과와 구별)"],
        ["지킬 경계", "지역 제한은 A부터 공통 적용, 검색 점수를 사실일 확률로 표시하지 않는다"],
        ["관련 지표", "Hit@5 = 허용 근거가 상위 5개 안에 있는 문항 수 / 답변 가능 17문항"],
      ],
    },
  },
  gen: {
    meta: { no: "05", eyebrow: "ANSWER GENERATION", owners: ["강성수"] },
    card: {
      title: { pre: "근거만큼만 답하는 일, ", accent: "답변 생성" },
      chips: ["상태 4종", "원질문 기준", "인용 검증"],
    },
    role: {
      name: "답변 생성",
      source: "ROADMAP.md 업무 분담 · docs/TEAM-SETUP.md 질문, 지역과 답변",
      rows: [
        ["받는 것", "원질문, 해석한 지역과 조건, 검색 후보"],
        ["넘기는 것", "상태(answered · needs_clarification · insufficient_evidence · error), 답변, 실제 인용"],
        ["지킬 경계", "원질문 기준으로 답하고, 후보·실제 입력·인용을 구분한다. 호출 오류는 정보 부족 대응 성공이 아니다"],
        ["관련 지표", "정답 충족 · 근거 적합 (/17) · 근거 없음 대응 (/3)"],
      ],
    },
  },
  screen: {
    meta: { no: "06", eyebrow: "PLACE & SCREEN", owners: ["이명지", "이승주"] },
    card: {
      title: { pre: "근거와 장소를 나눠 보여 주는 일, ", accent: "화면" },
      chips: ["문서와 장소 분리", "장소 상태 3종", "관찰 패널"],
    },
    role: {
      name: "장소와 화면",
      source: "docs/TEAM-SETUP.md 질문, 지역과 답변 · ROADMAP.md 업무 분담",
      rows: [
        ["받는 것", "응답 상태와 실제 인용, 문서와 별도 형식의 장소 결과"],
        ["넘기는 것", "질문·상태·근거·장소 목록과 지도 화면, 관찰 패널과 비교 화면"],
        ["지킬 경계", "결과 없음·조회 오류·좌표 누락을 구분하고, 기준 위치 없이 가까운 순서를 만들지 않는다"],
        ["관련 지표", "지도와 지역 인식은 별도 기능 사례로 검증"],
      ],
    },
  },
  evalc: {
    meta: { no: "07", eyebrow: "EVALUATION", owners: ["강성수", "이승주", "이명지"] },
    card: {
      title: { pre: "기준을 먼저 세우는 일, ", accent: "평가" },
      chips: ["개발 10 · 최종 20", "최종 80건", "실패 원인 분류"],
    },
    role: {
      name: "평가",
      source: "docs/problem.md 평가셋과 최종 80건 · 지표와 실패 기록",
      rows: [
        ["받는 것", "공통 실행기의 실행 원본 (후보 · 실제 입력 · 답변 · 인용)"],
        ["넘기는 것", "검색 지표, 답변 평가, 실패 분류, 비교 화면"],
        ["지킬 경계", "정답표는 색인·생성·리라이트 입력 금지, Ragas 점수는 사람 판정을 대체하지 않는다"],
        ["관련 지표", "Hit@5 · 정답 충족 · 근거 적합 (/17) · 근거 없음 대응 (/3)"],
      ],
    },
  },
  integ: {
    meta: { no: "08", eyebrow: "INTEGRATION & RECORDS", owners: ["양석호"] },
    card: {
      title: { pre: "모든 단계를 한 줄로 꿰는 일, ", accent: "실행 기록" },
      chips: ["요청 ID로 연결", "버전 고정", "원본 보존"],
    },
    role: {
      name: "통합",
      source: "ROADMAP.md 업무 분담 · docs/TEAM-SETUP.md 공동 입출력, 자료와 기록",
      rows: [
        ["받는 것", "각 담당 모듈의 공개 호출 지점"],
        ["넘기는 것", "공통 규격, 공통 RAG 함수, 평가 실행기, 실행 원본"],
        ["지킬 경계", "다른 담당자의 내부 로직과 평가 판단을 대신 구현하지 않고, 원본 실패와 재시도를 덮어쓰지 않는다"],
        ["관련 지표", "성공 수 / 전체 시도 수, 응답 시간 평균·중앙값, 오류와 timeout"],
      ],
    },
  },
  roadmap: {
    meta: { no: "09", eyebrow: "ROADMAP", owners: ALL },
    card: {
      title: { pre: "다섯 파트가 함께 가는 길, ", accent: "7 STEP" },
      chips: ["STEP 2~4 병렬", "개선 루프", "버전 고정 후 80건"],
    },
  },
  outro: {
    meta: { no: "10", eyebrow: "WRAP-UP", owners: ALL },
    card: { title: { pre: "", accent: "" }, chips: [] },
  },
};

export const OUTRO_LINES: Array<[string, string]> = [
  ["이정은", "원문과 조건이 보존된 자료, 원질문과 변환 질의"],
  ["이명지", "지역 해석, A/B/C 후보와 순위, 장소 결과, Hit@5"],
  ["강성수", "상태·답변·실제 인용, Ragas 평가와 Langfuse 추적"],
  ["이승주", "화면과 지도, 관찰 패널, 최종 평가셋과 실패 분석"],
  ["양석호", "공통 규격, RAG 함수, 평가 실행기, 실행 원본"],
];
export const OUTRO_NOTE = "아직 팀 합의 전: 상태 판정 위치 · 통과 임계값 · 인용 실패 처리";
