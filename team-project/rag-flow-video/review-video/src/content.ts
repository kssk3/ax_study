// Script of the video: what each section says. Timing lives in timeline.ts.
export const FPS = 30;

export const INTRO = {
  title: "리뷰 과정 한눈에 보기",
  subtitle: "코드 모션그래픽으로 보는 3가지 핵심",
};

export type Section = {
  svgIndex: number; // index into SVGS (data.ts)
  loops: number; // how many animation loops the scene plays
  title: string;
  takeaway: string;
  points: string[]; // revealed one by one during the scene
  // seconds into the scene when each point appears, synced to the SVG's own timeline
  // (flow: lead 0.4 + k*step_time; stepper: lead 0.3 + k*step_time; magic_move: 0.4 / 0.4+hold+move)
  pointAt: number[];
};

export const SECTIONS: Section[] = [
  {
    svgIndex: 0,
    loops: 1,
    title: "리뷰 루프",
    takeaway: "고치면 다시 검증받는다",
    points: [
      "verifier = 한 단계 위 모델(Opus xhigh), 읽기 전용",
      "재리뷰는 수정이 만든 새 버그(회귀)를 잡기 위해",
    ],
    pointAt: [3.6, 8.4], // path step 2 (verifier) and step 5 (back to verifier)
  },
  {
    svgIndex: 1,
    loops: 1,
    title: "잡힌 예외 판별",
    takeaway: "예외 뒤에 같은 프레임에서 다음 줄이 실행되면 → 처리된 것",
    points: [
      "exception 이벤트: '예외 났음' 표시",
      "다음 line 이벤트: 표시 해제 → return을 정상 기록",
    ],
    pointAt: [2.1, 3.9], // step 2 (raise on line 3) and step 3 (line 4 runs)
  },
  {
    svgIndex: 2,
    loops: 2,
    title: "재귀 버그 수정",
    takeaway: "칸 하나를 공유하던 기록을 호출(frame)마다 따로",
    points: [
      "before: 재귀 호출이 서로의 기록을 덮어씀",
      "after: id(frame)를 키로 호출별로 보관",
    ],
    pointAt: [0.4, 4.0], // before state shown, after state lands (hold 2.6 + move 1.0)
  },
];

export const OUTRO = {
  title: "정리",
  lines: [
    "리뷰는 다른 눈이 한다: 새 컨텍스트 + 한 단계 위 모델",
    "리뷰어는 보고만, 판단과 수정은 작성자가",
    "고친 뒤엔 재현으로 확인하고 다시 리뷰받는다",
  ],
};
