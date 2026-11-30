import React from "react";
import { interpolate } from "remotion";
import { BAD, MONO, Node, OK, Pill, SceneShell, T, useSteps } from "./kit";
import { CH } from "./content";

export type SceneDef = { captions: string[]; stepSec: number; Comp: React.FC<{ frames: number }> };

const Arrow: React.FC<{ d: string; color?: string; dash?: boolean; op?: number; id: string }> = ({
  d,
  color = T.line,
  dash,
  op = 1,
  id,
}) => (
  <>
    <defs>
      <marker id={id} viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
        <path d="M0 0L10 5L0 10z" fill={color} />
      </marker>
    </defs>
    <path d={d} fill="none" stroke={color} strokeWidth={3} strokeDasharray={dash ? "10 8" : undefined} markerEnd={`url(#${id})`} opacity={op} />
  </>
);

const Label: React.FC<{ children: React.ReactNode; color?: string }> = ({ children, color = T.muted }) => (
  <div style={{ fontFamily: MONO, fontSize: 20, letterSpacing: "0.08em", color }}>{children}</div>
);

// ------------------------------------------------------------------ 00 intro

const INTRO_CAPS = [
  "가상 문서에는 '평일 입실은 오후 6시까지'만 적혀 있습니다.",
  "금요일 시간을 물으면 이 구절을 찾아 오후 6시까지라고 답합니다.",
  "토요일 시간을 물으면 평일 구절이 검색돼도 근거로 쓰지 않습니다.",
  "확인한 자료로는 토요일 시간을 안내할 수 없다고 답합니다.",
];
const IntroScene: React.FC<{ frames: number }> = ({ frames }) => {
  const st = useSteps(INTRO_CAPS.length, 2.6);
  const q1 = st.on(1), q2 = st.on(2), a2 = st.on(3);
  return (
    <SceneShell ch={CH.intro.meta} title={{ pre: "찾은 근거로 ", accent: "답할 수 있는 만큼만", post: " 답한다" }} badges={["가상 예시"]} captions={INTRO_CAPS} step={st.step} capIn={st.on(st.step)} frames={frames} source="docs/problem.md · 사용할 사람과 해결할 일">
      <svg width="1776" height="500" style={{ position: "absolute", inset: 0 }}>
        <Arrow id="i1" d="M700 250 C 780 250, 780 120, 880 120" color={OK} op={q1} />
        <Arrow id="i2" d="M700 250 C 780 250, 780 360, 880 360" color={BAD} dash op={q2} />
      </svg>
      <Node x={80} y={170} w={620} h={160} state="done">
        <Label>문서 (가상)</Label>
        <div style={{ fontSize: 36, fontWeight: 700, color: T.text, marginTop: 14 }}>평일 입실은 오후 6시까지</div>
      </Node>
      <div style={{ position: "absolute", left: 890, top: 80, opacity: q1, display: "flex", gap: 20, alignItems: "center" }}>
        <Pill size={30}>금요일엔 몇 시까지예요?</Pill>
        <Pill size={30} color={OK} border={OK}>오후 6시까지</Pill>
      </div>
      <div style={{ position: "absolute", left: 890, top: 320, opacity: q2, display: "flex", gap: 20, alignItems: "center" }}>
        <Pill size={30}>토요일엔 몇 시까지예요?</Pill>
        <div style={{ opacity: a2 }}>
          <Pill size={30} color={T.accent} border={T.accent}>확인한 자료로는 안내 불가</Pill>
        </div>
      </div>
      <div style={{ position: "absolute", left: 750, top: 400, opacity: q2, fontSize: 24, color: BAD, fontWeight: 600 }}>
        평일 구절 ≠ 토요일 근거
      </div>
    </SceneShell>
  );
};
export const introScene: SceneDef = { captions: INTRO_CAPS, stepSec: 2.6, Comp: IntroScene };

// ------------------------------------------------------------------ 01 map

const NW = 210, NH = 104;
const COL = [40, 290, 540, 790, 1040, 1290, 1540];
const ROW = { top: 50, mid: 198, bot: 346 };
const NODES = {
  ui: { x: COL[0], y: ROW.top, name: "Streamlit 화면", owner: "이승주" },
  ev: { x: COL[0], y: ROW.bot, name: "평가 실행기", owner: "양석호" },
  rag: { x: COL[1], y: ROW.mid, name: "공통 RAG 함수", owner: "양석호" },
  reg: { x: COL[2], y: ROW.mid, name: "지역·조건 해석", owner: "이명지" },
  rew: { x: COL[3], y: ROW.top, name: "질문 다듬기", owner: "이정은" },
  sea: { x: COL[4], y: ROW.top, name: "A/B/C 검색", owner: "이명지" },
  gen: { x: COL[5], y: ROW.top, name: "답변 생성", owner: "강성수" },
  pla: { x: COL[4], y: ROW.bot, name: "장소 조회", owner: "이명지" },
  out: { x: COL[6], y: ROW.mid, name: "응답·인용·기록", owner: "강성수 · 양석호" },
} as const;
type NK = keyof typeof NODES;
const MAP_CAPS = [
  "질문은 Streamlit 화면에서 들어옵니다.",
  "평가 실행기도 같은 공통 RAG 함수를 부릅니다.",
  "먼저 지역과 조건을 해석합니다. 동 이름은 구로 바꿉니다.",
  "문서 경로: 질문 다듬기, 실패하면 원질문으로 갑니다.",
  "A/B/C 검색이 지역 제한을 적용해 후보를 찾습니다.",
  "생성기는 원질문 기준으로 답하고 상태를 정합니다.",
  "장소 경로: 장소 조회 결과는 문서와 별도 형식으로 갑니다.",
  "두 경로는 응답·실제 인용·실행 기록에서 만나 화면과 평가로 갑니다.",
];
const LIT: NK[][] = [["ui"], ["ev", "rag"], ["reg"], ["rew"], ["sea"], ["gen"], ["pla"], ["out"]];
const EDGES: Array<[NK, NK]> = [["ui", "rag"], ["ev", "rag"], ["rag", "reg"], ["reg", "rew"], ["rew", "sea"], ["sea", "gen"], ["gen", "out"], ["reg", "pla"], ["pla", "out"]];
const ctr = (k: NK) => ({ x: NODES[k].x + NW / 2, y: NODES[k].y + NH / 2 });
const MAIN_DOT: NK[] = ["ui", "rag", "reg", "rew", "sea", "gen", "gen", "out"];

const MapScene: React.FC<{ frames: number }> = ({ frames }) => {
  const st = useSteps(MAP_CAPS.length, 2.6);
  const litAt = (k: NK) => LIT.findIndex((g) => g.includes(k));
  const state = (k: NK) => (litAt(k) === st.step ? "active" : litAt(k) < st.step ? "done" : "idle");
  const lerp = (a: NK, b: NK, p: number) => ({ x: ctr(a).x + (ctr(b).x - ctr(a).x) * p, y: ctr(a).y + (ctr(b).y - ctr(a).y) * p });
  const prev = MAIN_DOT[Math.max(0, st.step - 1)], cur = MAIN_DOT[st.step];
  const dot = lerp(prev, cur, st.step === 0 ? 1 : st.on(st.step));
  const dot2 = st.step < 6 ? null : st.step === 6 ? lerp("reg", "pla", st.on(6)) : lerp("pla", "out", st.on(7));
  return (
    <SceneShell ch={CH.map.meta} title={{ pre: "화면과 평가는 ", accent: "같은 함수", post: "를 부른다" }} captions={MAP_CAPS} step={st.step} capIn={st.on(st.step)} frames={frames} source="docs/architecture.md · 연결 원칙">
      <svg width="1776" height="500" style={{ position: "absolute", inset: 0 }}>
        {EDGES.map(([a, b]) => {
          const on = Math.max(litAt(a), litAt(b)) <= st.step;
          return (
            <line
              key={a + b}
              x1={NODES[a].x + NW}
              y1={ctr(a).y}
              x2={NODES[b].x}
              y2={ctr(b).y}
              stroke={on ? T.accent : T.line}
              strokeWidth={on ? 3 : 2}
              opacity={on ? 0.9 : 0.6}
            />
          );
        })}
      </svg>
      {(Object.keys(NODES) as NK[]).map((k) => (
        <Node key={k} x={NODES[k].x} y={NODES[k].y} w={NW} h={NH} state={state(k)}>
          <div style={{ fontSize: 25, fontWeight: 700, color: T.text, whiteSpace: "nowrap" }}>{NODES[k].name}</div>
          <div style={{ fontSize: 20, fontWeight: 600, color: T.accent, marginTop: 8 }}>{NODES[k].owner}</div>
        </Node>
      ))}
      <svg width="1776" height="500" style={{ position: "absolute", inset: 0 }}>
        <circle cx={dot.x} cy={dot.y - NH / 2 - 14} r={11} fill={T.accent} />
        {dot2 && <circle cx={dot2.x} cy={dot2.y - NH / 2 - 14} r={11} fill={T.accent} />}
      </svg>
    </SceneShell>
  );
};
export const mapScene: SceneDef = { captions: MAP_CAPS, stepSec: 2.6, Comp: MapScene };

// ------------------------------------------------------------------ 02 data

const DATA_CAPS = [
  "두 자치구 원문에 같은 문장이 있습니다.",
  "본문만 보면 하나로 합쳐도 될 것 같습니다.",
  "하지만 두 청크는 적용 지역 태그가 다릅니다.",
  "본문이 같아도 출처와 지역 조건이 다르면 따로 보존합니다.",
];
const Chunk: React.FC<{ id: string; district: string; x: number; lit: boolean }> = ({ id, district, x, lit }) => (
  <div style={{ position: "absolute", top: 120, left: x, width: 560, background: T.surface, border: `2px solid ${T.line}`, borderRadius: 22, padding: "24px 30px", boxSizing: "border-box" }}>
    <div style={{ fontFamily: MONO, fontSize: 22, color: T.muted }}>{id}</div>
    <div style={{ fontSize: 36, fontWeight: 700, color: T.text, marginTop: 10 }}>배출은 규칙 A를 따릅니다</div>
    <div style={{ display: "flex", gap: 12, marginTop: 20 }}>
      <Pill size={24} color={lit ? T.accent : T.text} border={lit ? T.accent : T.line} bg={lit ? T.accentSoft : "transparent"}>{district}</Pill>
      <Pill size={24} color={T.muted} bg="transparent">원문 위치 3절</Pill>
      <Pill size={24} color={T.muted} bg="transparent">v1</Pill>
    </div>
  </div>
);
const DataScene: React.FC<{ frames: number }> = ({ frames }) => {
  const st = useSteps(DATA_CAPS.length, 2.6);
  const gap = 160 - 150 * st.on(1) + 150 * st.bounce(3);
  const left = (1776 - (560 * 2 + gap)) / 2;
  return (
    <SceneShell ch={CH.data.meta} title={{ pre: "같은 본문도 출처가 다르면 ", accent: "따로 남긴다" }} badges={["가상 예시", "설계 기준 · 구현 전"]} captions={DATA_CAPS} step={st.step} capIn={st.on(st.step)} frames={frames} source="docs/TEAM-SETUP.md · 자료와 기록">
      <Chunk id="chunk-sdm-07" district="서대문구" x={left} lit={st.step >= 2} />
      <Chunk id="chunk-sp-07" district="송파구" x={left + 560 + gap} lit={st.step >= 2} />
      <div style={{ position: "absolute", left: 0, right: 0, top: 400, textAlign: "center", fontSize: 34, fontWeight: 700, color: T.accent, opacity: st.on(3) }}>
        본문이 같아도 합치지 않음
      </div>
    </SceneShell>
  );
};
export const dataScene: SceneDef = { captions: DATA_CAPS, stepSec: 2.6, Comp: DataScene };

// ------------------------------------------------------------------ 03 query & region

const QUERY_CAPS = [
  "사용자가 동 이름을 넣어 질문합니다.",
  "동 이름 '연희동'을 해석해 지역을 서대문구로 정합니다.",
  "질문 다듬기가 검색용 변환 질의를 만들고, 원질문은 그대로 남습니다.",
  "변환이 실패하면 원질문으로 검색하고 실패 상태를 기록합니다.",
  "동 이름이 모호하거나 선택한 구와 충돌하면 정하지 않고 되묻습니다.",
];
const QueryScene: React.FC<{ frames: number }> = ({ frames }) => {
  const st = useSteps(QUERY_CAPS.length, 2.8);
  const fly = st.on(1);
  const chipX = interpolate(fly, [0, 1], [70, 1170]);
  const chipY = interpolate(fly, [0, 1], [120, 96]);
  const conv = st.on(2), fail = st.on(3), amb = st.on(4);
  return (
    <SceneShell ch={CH.query.meta} title={{ pre: "다듬어도 ", accent: "원질문은 남는다" }} badges={["가상 예시", "설계 기준 · 구현 전"]} captions={QUERY_CAPS} step={st.step} capIn={st.on(st.step)} frames={frames} source="docs/problem.md · 질문, 근거와 응답의 기준">
      <svg width="1776" height="500" style={{ position: "absolute", inset: 0 }}>
        <Arrow id="q1" d="M420 170 V 220" color={T.line} op={conv} />
        <Arrow id="q2" d="M800 280 H 1130" color={T.accent} op={conv * (1 - fail)} />
        <Arrow id="q3" d="M790 172 C 860 200, 1220 186, 1290 216" color={T.accent} op={fail} />
      </svg>
      <Node x={40} y={40} w={760} h={130} state="done">
        <Label>원질문</Label>
        <div style={{ fontSize: 34, fontWeight: 700, color: T.text, marginTop: 10 }}>
          <span style={{ opacity: 1 - fly * 0.15 }}>연희동</span>인데 페트병 어떻게 버려요?
        </div>
      </Node>
      <Node x={900} y={40} w={420} h={130} state={st.step === 1 ? "active" : "done"}>
        <Label>해석한 지역</Label>
        <div style={{ fontSize: 34, fontWeight: 700, color: T.accent, marginTop: 10, opacity: fly }}>서대문구</div>
      </Node>
      <div style={{ position: "absolute", left: chipX, top: chipY, opacity: st.on(0) * (1 - fly * 0.0) }}>
        <Pill size={22} color={T.accent} border={T.accent} bg={T.accentSoft}>연희동</Pill>
      </div>
      <div style={{ opacity: conv }}>
        <Node x={40} y={220} w={760} h={130} state={st.step === 2 ? "active" : "done"}>
          <Label>변환 질의</Label>
          <div style={{ fontSize: 32, fontWeight: 700, color: T.text, marginTop: 10, opacity: 1 - fail * 0.6, textDecoration: fail > 0.5 ? "line-through" : "none" }}>
            서대문구 연희동 투명 페트병 배출 방법
          </div>
        </Node>
      </div>
      <div style={{ position: "absolute", left: 640, top: 232, opacity: fail }}>
        <Pill size={22} color={BAD} border={BAD} bg="transparent">변환 실패 · 상태 기록</Pill>
      </div>
      <div style={{ opacity: conv }}>
        <Node x={1140} y={220} w={420} h={130} state={st.step >= 2 && st.step <= 3 ? "active" : "done"}>
          <Label>검색 질의로 사용</Label>
          <div style={{ fontSize: 30, fontWeight: 700, color: T.text, marginTop: 10 }}>{fail > 0.5 ? "원질문" : "변환 질의"}</div>
        </Node>
      </div>
      <div style={{ position: "absolute", left: 40, top: 392, display: "flex", gap: 18, alignItems: "center", opacity: amb }}>
        <Pill size={26} color={T.text}>OO동 (모호하거나 선택한 구와 충돌)</Pill>
        <span style={{ fontSize: 34, color: T.muted }}>→</span>
        <Pill size={26} color={T.accent} border={T.accent} bg={T.accentSoft}>needs_clarification · 되묻기</Pill>
      </div>
    </SceneShell>
  );
};
export const queryScene: SceneDef = { captions: QUERY_CAPS, stepSec: 2.8, Comp: QueryScene };

// ------------------------------------------------------------------ 04 search A/B/C

const SEARCH_CAPS = [
  "질문 지역은 서대문구. 후보 저장소에는 두 구의 청크가 섞여 있습니다.",
  "지역 제한을 A 검색부터 적용해 송파구 청크를 뺍니다.",
  "A Vector: 허용 근거가 상위 5개 밖(6위)에 있습니다.",
  "B BM25 + Vector 결합: 허용 근거가 3위로 올라옵니다.",
  "C 재정렬(reranker) 추가: 허용 근거가 1위가 됩니다.",
  "Hit@5는 허용 근거가 상위 5개 안에 하나라도 있으면 1로 셉니다.",
];
const POOL = ["sdm-01", "sdm-02", "sp-01", "sdm-03", "sdm-04", "sp-02", "sdm-05", "sdm-06"];
const KEEP = POOL.filter((p) => p.startsWith("sdm"));
const GOLD = "sdm-03";
const LANES: Array<{ name: string; order: string[]; at: number }> = [
  { name: "A · Vector", order: ["sdm-01", "sdm-05", "sdm-02", "sdm-06", "sdm-04", "sdm-03"], at: 2 },
  { name: "B · BM25+Vector", order: ["sdm-01", "sdm-05", "sdm-03", "sdm-02", "sdm-06", "sdm-04"], at: 3 },
  { name: "C · +재정렬", order: ["sdm-03", "sdm-01", "sdm-05", "sdm-02", "sdm-04", "sdm-06"], at: 4 },
];
const SX = (i: number) => 330 + i * 236;

const SearchScene: React.FC<{ frames: number }> = ({ frames }) => {
  const st = useSteps(SEARCH_CAPS.length, 2.8);
  const poolOut = st.on(2);
  const hit = st.on(5);
  return (
    <SceneShell ch={CH.search.meta} title={{ pre: "같은 후보도 ", accent: "방식마다 순위가 다르다" }} badges={["가상 예시", "순위는 설명용"]} captions={SEARCH_CAPS} step={st.step} capIn={st.on(st.step)} frames={frames} source="docs/problem.md · 확정 범위, 지표와 실패 기록">
      {/* pool (steps 0-1) */}
      <div style={{ opacity: 1 - poolOut }}>
        {POOL.map((id, i) => {
          const sp = id.startsWith("sp");
          const gone = sp ? st.on(1) : 0;
          return (
            <div key={id} style={{ position: "absolute", left: 200 + (i % 4) * 360, top: 110 + Math.floor(i / 4) * 150, opacity: 1 - gone * 0.85, transform: `scale(${1 - gone * 0.1})` }}>
              <Node x={0} y={0} w={320} h={110} state="done">
                <div style={{ fontFamily: MONO, fontSize: 24, color: T.text }}>{id}</div>
                <div style={{ fontSize: 22, fontWeight: 600, color: sp ? T.muted : T.accent, marginTop: 8 }}>{sp ? "송파구" : "서대문구"}</div>
              </Node>
            </div>
          );
        })}
      </div>
      {/* lanes (steps 2-5) */}
      {LANES.map((ln, li) => {
        const v = st.on(ln.at);
        const y = 40 + li * 150;
        const rank = ln.order.indexOf(GOLD);
        return (
          <div key={ln.name} style={{ opacity: v }}>
            <div style={{ position: "absolute", left: 40, top: y + 18, fontSize: 28, fontWeight: 700, color: T.text }}>{ln.name}</div>
            <div style={{ position: "absolute", left: 40, top: y + 62, opacity: hit }}>
              <Pill size={22} color={rank < 5 ? OK : BAD} border={rank < 5 ? OK : BAD} bg="transparent">
                Hit@5 = {rank < 5 ? 1 : 0}
              </Pill>
            </div>
            <div style={{ position: "absolute", left: SX(0) - 14, top: y - 8, width: 5 * 236 + 6, height: 124, border: `2px dashed ${T.accent}`, borderRadius: 18, opacity: hit }} />
            {ln.order.map((id, ri) => {
              const from = KEEP.indexOf(id);
              const x = interpolate(v, [0, 1], [SX(from), SX(ri)]);
              const gold = id === GOLD;
              return (
                <div key={id} style={{ position: "absolute", left: x, top: y + 8 }}>
                  <Node x={0} y={0} w={210} h={92} state={gold ? "active" : "done"}>
                    <div style={{ fontFamily: MONO, fontSize: 20, color: T.muted }}>{ri + 1}위</div>
                    <div style={{ fontFamily: MONO, fontSize: 24, color: gold ? T.accent : T.text, marginTop: 4 }}>{id}</div>
                  </Node>
                </div>
              );
            })}
          </div>
        );
      })}
      <div style={{ position: "absolute", right: 40, top: 456, opacity: poolOut, fontSize: 22, fontWeight: 600, color: T.accent }}>■ 허용 근거 = {GOLD}</div>
    </SceneShell>
  );
};
export const searchScene: SceneDef = { captions: SEARCH_CAPS, stepSec: 2.8, Comp: SearchScene };
