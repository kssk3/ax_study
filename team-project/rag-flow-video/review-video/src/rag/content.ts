// Video script for the artifact "RAG 답변·평가 흐름". Scene behaviour comes from artifact.ts;
// this file only decides order, pacing and the text on intro/outro cards.
export const FPS = 30;

export const INTRO = {
  title: "RAG 답변·평가 흐름",
  subtitle: "답변 생성·평가 파트를 여섯 장면으로 따라갑니다",
  disclaimer: "카드 내용, ID, 점수, 토큰 수는 모두 이해를 돕기 위한 가상 예시입니다.",
};

export type Run = { opt: string | null; label?: string };
export type SectionPlan = {
  scene: number; // index into the artifact's SCENES
  stepSec: number; // seconds per step (artifact autoplay = 2.3)
  runs: Run[]; // scene 2 is played once per scenario
};

export const PLAN: SectionPlan[] = [
  { scene: 0, stepSec: 2.3, runs: [{ opt: null }] },
  {
    scene: 1,
    stepSec: 2.3,
    runs: [
      { opt: "nodong", label: "시나리오 ① 서대문구, 동 정보 없음" },
      { opt: "pass", label: "시나리오 ② 모두 통과" },
    ],
  },
  { scene: 2, stepSec: 2.3, runs: [{ opt: null }] },
  { scene: 3, stepSec: 1.7, runs: [{ opt: null }] },
  { scene: 4, stepSec: 2.3, runs: [{ opt: null }] },
  { scene: 5, stepSec: 2.3, runs: [{ opt: null }] },
];

export const OUTRO = {
  title: "정리",
  lines: [
    "검색: 구 규칙 질문엔 선택한 구의 근거만, 생성기엔 상위 3개",
    "생성기: 관문에 걸리면 그 자리에서 상태 결정, 전부 통과해야 answered",
    "인용 검증: 모델이 붙인 인용 ID는 코드로 확인, 통과한 것만 sources",
    "원인 분류: 검색 → 순위 → 생성 → 인용 순서로 내려가며 담당자를 찾는다",
    "Ragas: 의미 판단만 맡기고, 사람 채점과의 일치율부터 확인",
    "Langfuse: 질문 하나 = Trace 하나, 콜백 밖 호출은 토큰을 직접 기록",
  ],
  footnote: "판정 위치·임계값·인용 실패 처리 방식은 아직 팀 합의 전입니다.",
};
