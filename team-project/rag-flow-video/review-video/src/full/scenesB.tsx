import React from "react";
import { AbsoluteFill, interpolate, useCurrentFrame, useVideoConfig } from "remotion";
import { BAD, MONO, Node, OK, OwnerBar, Pill, SceneShell, STAGE, T, Title, TitleText, WARN, useFade, useIn, useSteps } from "./kit";
import { CH, OUTRO_LINES, OUTRO_NOTE } from "./content";
import { ART_META, DarkArtifactStage } from "./DarkArtifactStage";
import type { ChapterMeta } from "./kit";
import type { SceneDef } from "./scenesA";

// ------------------------------------------------------------------ reused artifact scenes

const artScene = (o: {
  ch: ChapterMeta;
  scene: number;
  opt: string | null;
  stepSec: number;
  title: Title;
  badges: string[];
  source: string;
}): SceneDef => {
  const captions = ART_META[o.scene].captions(o.opt);
  const Comp: React.FC<{ frames: number }> = ({ frames }) => {
    const f = useCurrentFrame();
    const { fps } = useVideoConfig();
    const st = useSteps(captions.length, o.stepSec);
    const dt = f / fps - st.step * o.stepSec;
    return (
      <SceneShell ch={o.ch} title={o.title} badges={o.badges} captions={captions} step={st.step} capIn={st.on(st.step)} frames={frames} source={o.source} tall>
        <DarkArtifactStage scene={o.scene} opt={o.opt} step={st.step} dt={dt} boxW={STAGE.w} boxH={614} />
      </SceneShell>
    );
  };
  return { captions, stepSec: o.stepSec, Comp };
};

export const genGateScene = artScene({
  ch: CH.gen.meta,
  scene: 1,
  opt: "nodong",
  stepSec: 2.6,
  title: { pre: "관문에 걸리면 ", accent: "그 자리에서 상태가 정해진다" },
  badges: ["가상 예시", "판정 위치 미합의"],
  source: "docs/TEAM-SETUP.md · 질문, 지역과 답변",
});
export const genCiteScene = artScene({
  ch: CH.gen.meta,
  scene: 2,
  opt: null,
  stepSec: 2.6,
  title: { pre: "모델이 붙인 인용도 ", accent: "코드로 다시 확인한다" },
  badges: ["가상 예시", "실패 인용 처리 미합의"],
  source: "docs/TEAM-SETUP.md · 질문, 지역과 답변",
});
export const evalSortScene = artScene({
  ch: CH.evalc.meta,
  scene: 3,
  opt: null,
  stepSec: 1.8,
  title: { pre: "오답은 ", accent: "원인별로 나눠 담당자에게" },
  badges: ["가상 예시"],
  source: "docs/problem.md · 지표와 실패 기록",
});

const Label: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <div style={{ fontFamily: MONO, fontSize: 20, letterSpacing: "0.08em", color: T.muted }}>{children}</div>
);

// ------------------------------------------------------------------ 06 place & screen

const SCREEN_CAPS = [
  "화면에는 질문, 응답 상태, 답변과 실제 근거가 나옵니다.",
  "장소 결과는 문서 인용과 따로, 목록과 지도로 보여 줍니다.",
  "결과 없음, 조회 오류, 좌표 누락은 서로 다른 상태로 표시합니다.",
  "기준 위치가 없으면 가까운 순서로 정렬하지 않습니다.",
  "관찰 패널은 검색 후보, 실제 입력, 답변 인용을 나눠 보여 줍니다.",
];
const ScreenScene: React.FC<{ frames: number }> = ({ frames }) => {
  const st = useSteps(SCREEN_CAPS.length, 2.8);
  const place = st.on(1), states = st.on(2), noLoc = st.on(3), obs = st.on(4);
  const layers: Array<[string, number]> = [["검색 후보", 1180], ["실제 모델 입력", 860], ["답변 인용", 540]];
  return (
    <SceneShell ch={CH.screen.meta} title={{ pre: "장소 결과는 ", accent: "문서와 다른 형식", post: "으로 보여 준다" }} badges={["가상 예시", "설계 기준 · 구현 전"]} captions={SCREEN_CAPS} step={st.step} capIn={st.on(st.step)} frames={frames} source="docs/TEAM-SETUP.md · 질문, 지역과 답변">
      <div style={{ opacity: 1 - obs }}>
        <Node x={40} y={30} w={820} h={440} state={st.step === 0 ? "active" : "done"}>
          <div style={{ display: "flex", gap: 14, alignItems: "center" }}>
            <Pill size={22}>연희동 페트병 배출 방법?</Pill>
            <Pill size={22} color={OK} border={OK} bg="transparent">answered</Pill>
          </div>
          <div style={{ marginTop: 26, display: "grid", gap: 14 }}>
            {[700, 620, 460].map((w) => (
              <div key={w} style={{ width: w, height: 18, borderRadius: 9, background: T.line }} />
            ))}
          </div>
          <div style={{ marginTop: 30 }}>
            <Label>실제 인용한 근거</Label>
            <div style={{ display: "flex", gap: 12, marginTop: 12 }}>
              <Pill size={22} color={T.accent} border={T.accent} bg={T.accentSoft}>구청 원문 · 3절</Pill>
              <Pill size={22} color={T.accent} border={T.accent} bg={T.accentSoft}>분리의 정석 · 품목</Pill>
            </div>
          </div>
        </Node>
        <div style={{ opacity: place }}>
          <Node x={900} y={30} w={836} h={440} state={st.step === 1 ? "active" : "done"}>
            <Label>장소 (문서와 별도 형식)</Label>
            <div style={{ display: "flex", gap: 20, marginTop: 16 }}>
              <div style={{ display: "grid", gap: 12, width: 330 }}>
                {["장소 A · 주소 · 출처", "장소 B · 주소 · 출처"].map((p) => (
                  <div key={p} style={{ border: `2px solid ${T.line}`, borderRadius: 14, padding: "12px 16px", fontSize: 22, color: T.text }}>{p}</div>
                ))}
                <div style={{ fontSize: 20, color: noLoc > 0.5 ? T.accent : T.muted, fontWeight: 600, opacity: noLoc }}>
                  기준 위치 없음 → 거리순 정렬 안 함
                </div>
              </div>
              <div style={{ position: "relative", width: 440, height: 250, border: `2px solid ${T.line}`, borderRadius: 14, background: "#161B21" }}>
                {[[120, 90], [300, 160]].map(([x, y]) => (
                  <div key={x} style={{ position: "absolute", left: x, top: y, width: 22, height: 22, borderRadius: "50% 50% 50% 0", transform: "rotate(-45deg)", background: T.accent }} />
                ))}
                <div style={{ position: "absolute", left: 14, bottom: 10, fontSize: 18, color: T.muted }}>지도</div>
              </div>
            </div>
            <div style={{ display: "flex", gap: 12, marginTop: 30, opacity: states }}>
              <Pill size={22} color={T.muted} bg="transparent">결과 없음</Pill>
              <Pill size={22} color={BAD} border={BAD} bg="transparent">조회 오류</Pill>
              <Pill size={22} color={WARN} border={WARN} bg="transparent">좌표 누락</Pill>
            </div>
          </Node>
        </div>
      </div>
      <div style={{ position: "absolute", left: 40, top: 40, opacity: obs }}>
        <Label>관찰 패널</Label>
        {layers.map(([name, w], i) => (
          <div
            key={name}
            style={{
              position: "absolute",
              top: 50 + i * interpolate(obs, [0, 1], [40, 130]),
              width: w,
              height: 96,
              borderRadius: 18,
              border: `2px solid ${i === 2 ? T.accent : T.line}`,
              background: i === 2 ? T.accentSoft : T.surface,
              display: "flex",
              alignItems: "center",
              padding: "0 26px",
              boxSizing: "border-box",
              fontSize: 30,
              fontWeight: 700,
              color: i === 2 ? T.accent : T.text,
            }}
          >
            {name}
          </div>
        ))}
      </div>
    </SceneShell>
  );
};
export const screenScene: SceneDef = { captions: SCREEN_CAPS, stepSec: 2.8, Comp: ScreenScene };

// ------------------------------------------------------------------ 07 evaluation (sets, 80 runs, metrics)

const EVAL_CAPS = [
  "개발 10문항과 최종 20문항은 처음부터 분리합니다.",
  "정답표와 허용 근거는 색인, 생성, 리라이트 입력에 넣지 않습니다.",
  "같은 최종 20문항을 네 구성으로 실행해 80건을 기록합니다.",
  "지표: Hit@5·정답 충족·근거 적합은 17문항, 근거 없음 대응은 3문항 기준입니다.",
];
const RUNS = ["A Vector · OFF", "B Hybrid · OFF", "C +reranker · OFF", "C + 질문 다듬기 · ON"];
const EvalScene: React.FC<{ frames: number }> = ({ frames }) => {
  const st = useSteps(EVAL_CAPS.length, 3.0);
  const wall = st.on(1) * (1 - st.on(2)), grid = st.on(2), met = st.on(3);
  return (
    <SceneShell ch={CH.evalc.meta} title={{ pre: "정답표는 ", accent: "검색과 생성에 들어가지 않는다" }} captions={EVAL_CAPS} step={st.step} capIn={st.on(st.step)} frames={frames} source="docs/problem.md · 평가셋과 최종 80건">
      <Node x={40} y={30} w={460} h={150} state={st.step === 0 ? "active" : "done"}>
        <div style={{ fontSize: 30, fontWeight: 800, color: T.text }}>개발 10문항</div>
        <div style={{ fontSize: 22, color: T.muted, marginTop: 10 }}>답변 가능 8 · 근거 없음 2</div>
        <div style={{ fontSize: 20, color: T.accent, marginTop: 6 }}>개선과 설정 조정에 사용</div>
      </Node>
      <Node x={40} y={210} w={460} h={150} state={st.step === 0 ? "active" : "done"}>
        <div style={{ fontSize: 30, fontWeight: 800, color: T.text }}>최종 20문항</div>
        <div style={{ fontSize: 22, color: T.muted, marginTop: 10 }}>직접 10 · 변형·조건 7 · 근거 없음 3</div>
        <div style={{ fontSize: 20, color: T.accent, marginTop: 6 }}>튜닝에서 분리, 최종 비교에만</div>
      </Node>
      <div style={{ opacity: wall }}>
        <div style={{ position: "absolute", left: 600, top: 66 }}>
          <Pill size={24} color={T.accent} border={T.accent} bg={T.accentSoft}>정답표 · 허용 근거</Pill>
        </div>
        <svg width="1776" height="500" style={{ position: "absolute", inset: 0 }}>
          <line x1="900" y1="90" x2="1120" y2="90" stroke={BAD} strokeWidth="3" strokeDasharray="10 8" />
          <line x1="1140" y1="20" x2="1140" y2="360" stroke={T.line} strokeWidth="6" />
          <text x="1140" y="100" textAnchor="middle" fontSize="54" fontWeight="800" fill={BAD}>✕</text>
        </svg>
        <div style={{ position: "absolute", left: 600, top: 62 }} />
        <Node x={1200} y={30} w={520} h={150} state="done">
          <div style={{ fontSize: 28, fontWeight: 700, color: T.text }}>색인 · 생성 · 리라이트 입력</div>
          <div style={{ fontSize: 22, color: T.muted, marginTop: 10 }}>원문 문서는 정상적으로 색인</div>
        </Node>
      </div>
      <div style={{ opacity: grid }}>
        {RUNS.map((r, ri) => (
          <div key={r}>
            <div style={{ position: "absolute", left: 560, top: 40 + ri * 78, fontSize: 24, fontWeight: 600, color: ri === 3 ? T.accent : T.text }}>{r}</div>
            {Array.from({ length: 20 }, (_, ci) => (
              <div
                key={ci}
                style={{
                  position: "absolute",
                  left: 900 + ci * 40,
                  top: 36 + ri * 78,
                  width: 32,
                  height: 36,
                  borderRadius: 7,
                  background: ci < Math.round(grid * 20) ? (ri === 3 ? T.accent : T.muted) : "transparent",
                  border: `2px solid ${T.line}`,
                  boxSizing: "border-box",
                }}
              />
            ))}
          </div>
        ))}
        <div style={{ position: "absolute", left: 1610, top: 350, fontSize: 36, fontWeight: 800, color: T.accent }}>= 80건</div>
      </div>
      <div style={{ position: "absolute", left: 40, top: 400, display: "flex", gap: 16, opacity: met }}>
        {["Hit@5 · /17", "정답 충족 · /17", "근거 적합 · /17", "근거 없음 대응 · /3"].map((m) => (
          <Pill key={m} size={26} color={T.accent} border={T.accent} bg={T.accentSoft}>{m}</Pill>
        ))}
      </div>
    </SceneShell>
  );
};
export const evalScene: SceneDef = { captions: EVAL_CAPS, stepSec: 3.0, Comp: EvalScene };

// ------------------------------------------------------------------ 08 integration & records

const INTEG_CAPS = [
  "같은 요청의 질문, 후보, 실제 입력, 답변, 인용, 오류를 각각 기록합니다.",
  "요청 ID 하나로 이 기록들을 꿰어 같은 요청을 끝까지 추적합니다.",
  "STEP 5에서 자료·동 매핑·별칭·모델·프롬프트·설정 버전을 고정합니다.",
  "실패와 재시도는 원본을 덮어쓰지 않고 나란히 남깁니다.",
];
const RECS = ["질문", "검색 후보", "실제 모델 입력", "답변", "실제 인용", "상태 · 오류"];
const VERS = ["문서 · 색인", "동 매핑", "별칭 사전", "모델", "프롬프트", "실행 설정"];
const IntegScene: React.FC<{ frames: number }> = ({ frames }) => {
  const st = useSteps(INTEG_CAPS.length, 2.8);
  const thread = st.on(1), lock = st.on(2), retry = st.on(3);
  return (
    <SceneShell ch={CH.integ.meta} title={{ pre: "한 요청의 기록은 ", accent: "하나의 ID로 묶인다" }} badges={["가상 예시", "설계 기준 · 구현 전"]} captions={INTEG_CAPS} step={st.step} capIn={st.on(st.step)} frames={frames} source="docs/TEAM-SETUP.md · 공동 입출력, 자료와 기록">
      {RECS.map((r, i) => (
        <Node key={r} x={40 + i * 285} y={30} w={260} h={90} state={st.step === 0 ? "active" : "done"}>
          <div style={{ fontSize: 26, fontWeight: 700, color: T.text, whiteSpace: "nowrap" }}>{r}</div>
        </Node>
      ))}
      <svg width="1776" height="500" style={{ position: "absolute", inset: 0 }}>
        <line x1="40" y1="160" x2={40 + 1690 * thread} y2="160" stroke={T.accent} strokeWidth="5" />
        {RECS.map((_, i) => (
          <line key={i} x1={170 + i * 285} y1="122" x2={170 + i * 285} y2="160" stroke={T.accent} strokeWidth="3" opacity={thread} />
        ))}
      </svg>
      <div style={{ position: "absolute", left: 40, top: 176, opacity: thread }}>
        <Pill size={22} color={T.accent} border={T.accent} bg={T.accentSoft}>요청 ID r-0001 (가상)</Pill>
      </div>
      <div style={{ position: "absolute", left: 40, top: 250, display: "flex", gap: 14, alignItems: "center", opacity: lock }}>
        <span style={{ fontFamily: MONO, fontSize: 22, color: T.muted, marginRight: 8 }}>STEP 5 고정</span>
        {VERS.map((v) => (
          <Pill key={v} size={22} color={T.accent} border={T.accent} bg="transparent">{v} · 고정</Pill>
        ))}
      </div>
      <div style={{ opacity: retry }}>
        <Node x={40} y={350} w={420} h={110} state="done">
          <div style={{ fontSize: 26, fontWeight: 700, color: BAD }}>1차 실행 · 실패</div>
          <div style={{ fontSize: 20, color: T.muted, marginTop: 8 }}>원본 그대로 보존</div>
        </Node>
        <Node x={500} y={350} w={420} h={110} state="done">
          <div style={{ fontSize: 26, fontWeight: 700, color: OK }}>재시도 · 별도 기록</div>
          <div style={{ fontSize: 20, color: T.muted, marginTop: 8 }}>원본 옆에 나란히</div>
        </Node>
        <div style={{ position: "absolute", left: 970, top: 388, fontSize: 30, fontWeight: 700, color: T.accent }}>원본 덮어쓰기 금지</div>
      </div>
    </SceneShell>
  );
};
export const integScene: SceneDef = { captions: INTEG_CAPS, stepSec: 2.8, Comp: IntegScene };

// ------------------------------------------------------------------ 09 roadmap

const ROAD_CAPS = [
  "STEP 1: 문제, 성공 기준과 최소 공통 규격을 합의합니다.",
  "STEP 2: 다섯 파트가 예시 입력으로 동시에 구현하고 평가셋을 준비합니다.",
  "STEP 3: 준비된 작은 기능부터 실제 데이터로 연결합니다.",
  "STEP 4: 개발 문항으로 실패를 찾고, 해당 담당이 고쳐 다시 연결합니다.",
  "STEP 5: 최종 평가 진입 조건을 확인하고 버전을 고정합니다.",
  "STEP 6~7: 최종 80건을 비교하고, 실패 분석과 타인 재현으로 제출합니다.",
];
const STEPS7 = ["합의", "병렬 구현", "작은 연결", "개선 루프", "버전 고정", "80건 비교", "분석·제출"];
const LANES5 = ["이정은 · 수집·질문", "이명지 · 검색·장소", "강성수 · 생성·평가", "이승주 · 화면·검증", "양석호 · 기반·통합"];
const BX = (i: number) => 40 + i * 245;
const RoadScene: React.FC<{ frames: number }> = ({ frames }) => {
  const st = useSteps(ROAD_CAPS.length, 2.8);
  const activeIdx = [[0], [1], [2], [3], [4], [5, 6]][st.step];
  const lanes = st.on(1), loop = st.on(3);
  return (
    <SceneShell ch={CH.roadmap.meta} title={{ pre: "작은 기능부터 ", accent: "먼저 연결한다" }} captions={ROAD_CAPS} step={st.step} capIn={st.on(st.step)} frames={frames} source="ROADMAP.md · 팀 공통 7단계, 병렬 작업 흐름">
      <svg width="1776" height="500" style={{ position: "absolute", inset: 0 }}>
        <defs>
          <marker id="loop-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
            <path d="M0 0L10 5L0 10z" fill={T.accent} />
          </marker>
        </defs>
        <path d={`M${BX(3) + 110} 70 C ${BX(3) + 110} 18, ${BX(2) + 110} 18, ${BX(2) + 110} 66`} fill="none" stroke={T.accent} strokeWidth="3" markerEnd="url(#loop-arrow)" opacity={loop} />
      </svg>
      <div style={{ position: "absolute", left: BX(3) + 130, top: 22, fontSize: 20, fontWeight: 600, color: T.accent, opacity: loop }}>개선 필요 → 다시 연결</div>
      {STEPS7.map((s, i) => (
        <Node key={s} x={BX(i)} y={72} w={220} h={92} state={activeIdx.includes(i) ? "active" : i < Math.min(...activeIdx) ? "done" : "idle"}>
          <div style={{ fontFamily: MONO, fontSize: 20, color: T.muted }}>STEP {i + 1}</div>
          <div style={{ fontSize: 26, fontWeight: 700, color: T.text, marginTop: 4 }}>{s}</div>
        </Node>
      ))}
      {LANES5.map((l, r) => (
        <div
          key={l}
          style={{
            position: "absolute",
            left: BX(1),
            top: 194 + r * 56,
            width: (BX(3) + 220 - BX(1)) * lanes,
            height: 44,
            borderRadius: 12,
            background: T.accentSoft,
            border: `2px solid ${T.accent}`,
            boxSizing: "border-box",
            overflow: "hidden",
            display: "flex",
            alignItems: "center",
            paddingLeft: 18,
            fontSize: 22,
            fontWeight: 600,
            color: T.text,
            whiteSpace: "nowrap",
          }}
        >
          {l}
        </div>
      ))}
    </SceneShell>
  );
};
export const roadScene: SceneDef = { captions: ROAD_CAPS, stepSec: 2.8, Comp: RoadScene };

// ------------------------------------------------------------------ outro

export const Outro: React.FC<{ frames: number }> = ({ frames }) => {
  const opacity = useFade(frames);
  const head = useIn(4);
  return (
    <AbsoluteFill style={{ opacity }}>
      <OwnerBar ch={CH.outro.meta} showEyebrow />
      <div style={{ position: "absolute", left: 72, top: 140, opacity: head, fontSize: 76, fontWeight: 800, color: T.text, letterSpacing: -2 }}>
        <TitleText t={{ pre: "정리, 누가 ", accent: "무엇을 넘기나" }} />
      </div>
      <div style={{ position: "absolute", left: 72, right: 72, top: 280, display: "grid", gap: 16 }}>
        {OUTRO_LINES.map(([who, what], i) => (
          <OutroRow key={who} delay={12 + i * 7} who={who} what={what} />
        ))}
      </div>
      <div style={{ position: "absolute", left: 72, top: 900, fontSize: 28, color: T.muted, opacity: useIn(52) }}>{OUTRO_NOTE}</div>
      <div style={{ position: "absolute", left: 72, right: 72, bottom: 30, display: "flex", fontFamily: MONO, fontSize: 19, color: T.muted }}>
        <span>근거: ROADMAP.md 업무 분담과 인계</span>
        <span style={{ marginLeft: "auto" }}>시안 v0 · 담당자 확인 전</span>
      </div>
    </AbsoluteFill>
  );
};
const OutroRow: React.FC<{ delay: number; who: string; what: string }> = ({ delay, who, what }) => {
  const v = useIn(delay);
  return (
    <div style={{ opacity: v, transform: `translateX(${(1 - v) * 30}px)`, display: "grid", gridTemplateColumns: "200px 1fr", alignItems: "center", background: T.surface, border: `2px solid ${T.line}`, borderRadius: 20, padding: "20px 34px" }}>
      <div style={{ fontSize: 30, fontWeight: 700, color: T.accent }}>{who}</div>
      <div style={{ fontSize: 31, color: T.text }}>{what}</div>
    </div>
  );
};
