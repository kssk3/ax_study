import React from "react";
import {
  AbsoluteFill,
  Easing,
  Sequence,
  interpolate,
  useCurrentFrame,
} from "remotion";
import { C, FONT, MONO } from "./theme";

/* Sources: best-driver-rag-project docs/problem.md, docs/TEAM-SETUP.md,
   docs/architecture.md, ROADMAP.md, eval/README.md, results/README.md (2026-11-24),
   plus the personal note .claude/notes/answer-eval.md for Ragas/Langfuse details.
   All IDs, sentences and numbers shown on screen are illustrative examples. */

const CL = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;
const EASE = Easing.bezier(0.2, 0.8, 0.2, 1);
const p = (f: number, s: number, d = 18) =>
  interpolate(f, [s, s + d], [0, 1], { ...CL, easing: EASE });

type Pos = { x: number; y: number; w?: number; h?: number };
const Abs: React.FC<Pos & { style?: React.CSSProperties; children?: React.ReactNode }> = ({
  x, y, w, h, style, children,
}) => (
  <div style={{ position: "absolute", left: x, top: y, width: w, height: h, boxSizing: "border-box", ...style }}>
    {children}
  </div>
);
/** Fades and lifts children in, starting at frame s. */
const In: React.FC<Pos & { f: number; s: number; d?: number; dy?: number; style?: React.CSSProperties; children?: React.ReactNode }> = ({
  f, s, d = 18, dy = 18, style, children, ...pos
}) => {
  const k = p(f, s, d);
  return (
    <Abs {...pos} style={{ opacity: k, transform: `translateY(${(1 - k) * dy}px)`, ...style }}>
      {children}
    </Abs>
  );
};
const box = (border = C.line, bg = C.panel): React.CSSProperties => ({
  background: bg, border: `2px solid ${border}`, borderRadius: 14, padding: "12px 16px",
});
const Mono: React.FC<{ children: React.ReactNode; color?: string; size?: number }> = ({ children, color = C.muted, size = 16 }) => (
  <span style={{ fontFamily: MONO, fontSize: size, color }}>{children}</span>
);
const Chip: React.FC<{ children: React.ReactNode; color?: string; bg?: string }> = ({ children, color = C.accent, bg = C.accentSoft }) => (
  <span style={{ display: "inline-block", fontSize: 16, padding: "5px 12px", borderRadius: 999, border: `1.5px solid ${color}`, color, background: bg, marginRight: 8, marginBottom: 8, whiteSpace: "nowrap" }}>
    {children}
  </span>
);
/** Horizontal arrow that draws from left to right. */
const HArrow: React.FC<{ f: number; s: number; x: number; y: number; w: number; color?: string; label?: string }> = ({ f, s, x, y, w, color = C.accent, label }) => {
  const k = p(f, s, 20);
  return (
    <>
      <Abs x={x} y={y} w={w * k} h={3} style={{ background: color, borderRadius: 2 }} />
      <Abs x={x + w * k - 10} y={y - 7} style={{ opacity: k, color, fontSize: 18, lineHeight: "16px" }}>▶</Abs>
      {label ? <Abs x={x} y={y - 30} w={w} style={{ opacity: k, textAlign: "center", fontSize: 15, color }}>{label}</Abs> : null}
    </>
  );
};

/* ---------------- shell: header + narration ---------------- */
type Cap = [number, string];
const Shell: React.FC<{ no: number; title: string; sub: string; dur: number; caps: Cap[]; children: React.ReactNode }> = ({
  no, title, sub, dur, caps, children,
}) => {
  const f = useCurrentFrame();
  const fade = Math.min(p(f, 0, 12), 1 - p(f, dur - 12, 12));
  let cur = caps[0];
  for (const c of caps) if (f >= c[0]) cur = c;
  const capK = p(f, cur[0], 10);
  return (
    <AbsoluteFill style={{ background: C.bg, color: C.ink, fontFamily: FONT, opacity: fade }}>
      <Abs x={48} y={30}>
        <Mono color={C.accent} size={15}>{`장면 ${no} / 8`}</Mono>
        <div style={{ fontSize: 34, fontWeight: 700, marginTop: 2, letterSpacing: -0.5 }}>{title}</div>
        <div style={{ fontSize: 17, color: C.muted, marginTop: 2 }}>{sub}</div>
      </Abs>
      {children}
      <Abs x={48} y={636} w={1184} h={60} style={{ background: C.panel2, borderLeft: `5px solid ${C.accent}`, borderRadius: "0 12px 12px 0", padding: "14px 20px" }}>
        <div style={{ fontSize: 22, opacity: capK, transform: `translateY(${(1 - capK) * 8}px)` }}>{cur[1]}</div>
      </Abs>
    </AbsoluteFill>
  );
};

/* ---------------- 1. role ---------------- */
const D1 = 210;
const S1: React.FC = () => {
  const f = useCurrentFrame();
  const nodes = [
    { t: "평가셋", s: "eval/dev.json", x: 110 },
    { t: "Ragas 채점", s: "src/evaluation/", x: 490 },
    { t: "Langfuse 추적", s: "src/observability/", x: 870 },
  ];
  return (
    <Shell no={1} title="내가 맡은 흐름" sub="답변 생성과 품질 추적 담당 · 강성수" dur={D1} caps={[
      [0, "내 담당 흐름: 평가셋 초안 → Ragas 자동 평가 → Langfuse 실행 추적"],
      [80, "Ragas는 src/evaluation/, Langfuse는 src/observability/ 안의 내 담당 부분입니다"],
      [150, "같은 폴더도 담당이 나뉩니다. Hit@5는 이명지, 최종셋 관리는 이승주"],
    ]}>
      {nodes.map((n, i) => (
        <In key={n.t} f={f} s={10 + i * 25} x={n.x} y={200} w={300} h={130} style={{ ...box(i === 0 ? C.line : C.accent), textAlign: "center", paddingTop: 30 }}>
          <div style={{ fontSize: 32, fontWeight: 700 }}>{n.t}</div>
          <Mono>{n.s}</Mono>
        </In>
      ))}
      <HArrow f={f} s={40} x={420} y={264} w={60} />
      <HArrow f={f} s={65} x={800} y={264} w={60} />
      <In f={f} s={100} x={110} y={380} w={1060}>
        <Chip>개발 문항 초안 (dev 10)</Chip>
        <Chip>Ragas 자동 평가</Chip>
        <Chip>Langfuse 추적</Chip>
        <Chip>자동 평가와 사람 판단 구분</Chip>
      </In>
      <In f={f} s={150} x={110} y={460} w={1060} style={{ fontSize: 19, color: C.muted, lineHeight: 1.7 }}>
        <div>· Hit@5 계산 → 검색 담당 <b style={{ color: C.ink }}>이명지</b></div>
        <div>· 최종셋(test 20) 관리 → <b style={{ color: C.ink }}>이승주</b> · 원문 근거 교차 확인 → <b style={{ color: C.ink }}>이정은</b></div>
        <div>· 공통 평가 실행기와 원본 저장 → <b style={{ color: C.ink }}>양석호</b></div>
      </In>
    </Shell>
  );
};

/* ---------------- 2. eval set ---------------- */
const D2 = 330;
const MiniCard: React.FC<{ color: string; bg: string; label?: string }> = ({ color, bg, label }) => (
  <div style={{ width: 34, height: 44, borderRadius: 6, border: `2px solid ${color}`, background: bg, fontSize: 11, color, textAlign: "center", paddingTop: 12, boxSizing: "border-box" }}>{label}</div>
);
const S2: React.FC = () => {
  const f = useCurrentFrame();
  const dev = [...Array(8).fill("a"), ...Array(2).fill("n")];
  const test = [...Array(10).fill("d"), ...Array(7).fill("v"), ...Array(3).fill("n")];
  const col = (t: string) =>
    t === "a" || t === "d" ? [C.ok, C.okSoft] : t === "v" ? [C.lane, "#1c2440"] : [C.muted, C.panel2];
  const lockK = p(f, 110, 15);
  return (
    <Shell no={2} title="평가셋: 정답은 원문에서, 채점에만" sub="docs/problem.md · eval/README.md" dur={D2} caps={[
      [0, "개발 10문항: 답변 가능 8 + 근거 없음 2. 개발 문항 초안은 내가 작성합니다"],
      [100, "최종 20문항은 준비 시점부터 잠급니다. 튜닝 금지, 관리는 이승주"],
      [160, "문항에는 질문·조건, 필수 사실, 허용 근거와 원문 위치, 판정 이유를 연결합니다"],
      [250, "정답표와 허용 근거는 채점에만. 검색 색인과 생성·리라이트 입력에 넣지 않습니다"],
    ]}>
      <In f={f} s={5} x={60} y={130} w={500} h={170} style={box()}>
        <div style={{ fontSize: 20, fontWeight: 700 }}>dev.json · 개발 10문항</div>
        <div style={{ display: "flex", gap: 8, marginTop: 14 }}>
          {dev.map((t, i) => {
            const [c, b] = col(t);
            return <div key={i} style={{ opacity: p(f, 15 + i * 5, 10) }}><MiniCard color={c} bg={b} /></div>;
          })}
        </div>
        <div style={{ marginTop: 10, fontSize: 15, color: C.muted }}>
          <span style={{ color: C.ok }}>■</span> 답변 가능 8 &nbsp; <span>■</span> 근거 없음 2
        </div>
      </In>
      <In f={f} s={60} x={600} y={130} w={620} h={170} style={box()}>
        <div style={{ fontSize: 20, fontWeight: 700 }}>test.json · 최종 20문항</div>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 5, marginTop: 14, width: 560 }}>
          {test.map((t, i) => {
            const [c, b] = col(t);
            return <div key={i} style={{ opacity: p(f, 65 + i * 2, 10), transform: "scale(0.62)", margin: -7 }}><MiniCard color={c} bg={b} /></div>;
          })}
        </div>
        <div style={{ marginTop: 6, fontSize: 15, color: C.muted }}>
          <span style={{ color: C.ok }}>■</span> 직접 검색 10 &nbsp; <span style={{ color: C.lane }}>■</span> 표현 변형·조건 구분 7 &nbsp; ■ 근거 없음 3
        </div>
        <Abs x={0} y={0} w={620} h={170} style={{ opacity: lockK * 0.92, background: C.bg, borderRadius: 12, display: "flex", alignItems: "center", justifyContent: "center", flexDirection: "column", border: `2px solid ${C.warn}` }}>
          <div style={{ fontSize: 40 }}>🔒</div>
          <div style={{ fontSize: 20, color: C.warn, fontWeight: 700 }}>튜닝 금지 · 관리 이승주</div>
        </Abs>
      </In>
      <In f={f} s={160} x={60} y={326} w={720} h={290} style={box(C.accent)}>
        <Mono color={C.accent}>문항 하나 (예시 · dev-03)</Mono>
        {[
          ["질문·조건", "연희동 생활쓰레기 언제 내놓나요? · 서대문구 · 동=연희동"],
          ["답변 가능 여부", "답변 가능"],
          ["필수 사실", "원문 구절에서 가져온 사실 ①, ②"],
          ["허용 근거", "chunk_id + 원문 URL + 위치(절·행·발췌)"],
          ["판정 이유", "왜 이 근거로 답할 수 있는지"],
        ].map(([k, v], i) => (
          <div key={k} style={{ display: "flex", gap: 14, marginTop: 10, opacity: p(f, 175 + i * 12, 12) }}>
            <div style={{ width: 130, color: C.muted, fontSize: 18 }}>{k}</div>
            <div style={{ fontSize: 18 }}>{v}</div>
          </div>
        ))}
      </In>
      <In f={f} s={250} x={820} y={340} w={400} h={260} style={box(C.bad, C.badSoft)}>
        <div style={{ fontSize: 20, fontWeight: 700, color: C.bad }}>✕ 넣지 않는 곳</div>
        <div style={{ fontSize: 18, marginTop: 10, lineHeight: 1.7 }}>
          검색 색인<br />생성 프롬프트·예시<br />질문 다듬기(리라이트) 입력
        </div>
        <div style={{ fontSize: 15, color: C.muted, marginTop: 10 }}>원문 문서는 정상 색인 · 정답표만 분리</div>
      </In>
    </Shell>
  );
};

/* ---------------- 3. runs ---------------- */
const D3 = 300;
const CONF = ["A Vector", "B Hybrid", "C +reranker", "C +리라이트"];
const S3: React.FC = () => {
  const f = useCurrentFrame();
  const filled = Math.floor(interpolate(f, [20, 140], [0, 80], CL));
  return (
    <Shell no={3} title="실행 기록: 채점의 재료" sub="docs/problem.md · results/README.md" dur={D3} caps={[
      [0, "최종 20문항을 4개 구성에 실행해 80건. 문서·모델·프롬프트·제한은 동일하게 고정"],
      [150, "공통 실행기(양석호)가 실행 원본을 results/에 저장합니다"],
      [190, "원본: 설정·버전, 후보·순위, 실제 생성 입력, 답변·인용, 상태, 시간·오류"],
      [255, "최초 실패, 재시도, 추가 실험은 덮어쓰지 않고 따로 남깁니다"],
    ]}>
      <Abs x={60} y={130} w={1160}>
        {CONF.map((c, r) => (
          <div key={c} style={{ display: "flex", alignItems: "center", gap: 6, marginBottom: 8 }}>
            <div style={{ width: 150, fontSize: 17, color: C.muted }}>{c}</div>
            {Array.from({ length: 20 }).map((_, i) => {
              const on = r * 20 + i < filled;
              return <div key={i} style={{ width: 42, height: 28, borderRadius: 5, background: on ? C.accent : C.panel2, border: `1px solid ${on ? C.accent : C.line}`, opacity: on ? 1 : 0.6 }} />;
            })}
          </div>
        ))}
        <div style={{ fontFamily: MONO, fontSize: 20, marginTop: 6, color: C.accent }}>{filled} / 80 건</div>
      </Abs>
      <In f={f} s={180} x={60} y={330} w={760} h={286} style={box(C.accent)}>
        <Mono color={C.accent}>실행 원본 1건 (예시)</Mono>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "8px 24px", marginTop: 10 }}>
          {[
            ["run_id · question_id", "r-001 · test-07"],
            ["구성·버전", "C +reranker · 문서/색인/모델/프롬프트"],
            ["후보·순위", "top5 chunk_id + 점수"],
            ["실제 생성 입력", "모델에 실제로 넣은 근거"],
            ["답변·인용", "answer + 인용 chunk_id"],
            ["상태", "answered / … / error"],
            ["시간·오류", "elapsed_ms · timeout · 재시도"],
          ].map(([k, v], i) => (
            <div key={k} style={{ opacity: p(f, 190 + i * 7, 10) }}>
              <div style={{ color: C.muted, fontSize: 15 }}>{k}</div>
              <div style={{ fontSize: 17 }}>{v}</div>
            </div>
          ))}
        </div>
      </In>
      <In f={f} s={255} x={860} y={350} w={360} h={200} style={box(C.warn, C.warnSoft)}>
        <div style={{ fontSize: 19, fontWeight: 700, color: C.warn }}>덮어쓰지 않기</div>
        <div style={{ fontSize: 17, marginTop: 10, lineHeight: 1.7 }}>r-001 최초 실행<br />r-001-retry1 재시도<br />r-002 수정 후 추가 실험</div>
      </In>
    </Shell>
  );
};

/* ---------------- 4. routing ---------------- */
const D4 = 270;
const S4: React.FC = () => {
  const f = useCurrentFrame();
  const targets = [
    { y: 130, t: "근거 없음 3문항 → 규칙 판정", s: "지어내지 않고 정보 부족 안내? → /3 · error는 실패", c: C.warn, bg: C.warnSoft, mine: true },
    { y: 290, t: "답변 가능 17문항 → Hit@5", s: "검색 지표 · 이명지 담당", c: C.muted, bg: C.panel2, mine: false },
    { y: 450, t: "답변 가능 17문항 → Ragas 자동 평가", s: "답변 쪽 평가 · 내 담당", c: C.accent, bg: C.accentSoft, mine: true },
  ];
  const dots = Array.from({ length: 12 }).map((_, i) => ({ i, t: i % 4 === 3 ? 0 : i % 2 }));
  return (
    <Shell no={4} title="문항 유형에 따라 갈라진다" sub="docs/problem.md 지표 정의" dur={D4} caps={[
      [0, "실행 기록은 문항 유형에 따라 서로 다른 채점으로 갑니다"],
      [70, "근거 없음 문항은 Ragas가 아니라 상태 규칙으로 판정합니다. 호출 오류는 성공이 아닙니다"],
      [140, "답변 가능 문항의 검색 쪽 Hit@5는 이명지 담당"],
      [195, "답변 쪽 평가가 Ragas로 갑니다. 여기서부터 내 담당"],
    ]}>
      <In f={f} s={0} x={60} y={250} w={240} h={150} style={{ ...box(C.accent), textAlign: "center", paddingTop: 36 }}>
        <div style={{ fontSize: 24, fontWeight: 700 }}>실행 기록</div>
        <Mono>results/ · 80건</Mono>
      </In>
      {targets.map((t, k) => (
        <In key={t.t} f={f} s={50 + k * 60} x={640} y={t.y} w={580} h={120} style={{ ...box(t.c, t.bg), paddingTop: 22, opacity: undefined }}>
          <div style={{ fontSize: 23, fontWeight: 700, color: t.mine ? C.ink : C.muted }}>{t.t}</div>
          <div style={{ fontSize: 17, color: t.c === C.muted ? C.muted : t.c, marginTop: 6 }}>{t.s}</div>
        </In>
      ))}
      {dots.map((d) => {
        const lane = d.t === 0 ? 0 : d.i % 3 === 1 ? 1 : 2;
        const start = 60 + d.i * 12 + lane * 10;
        const k = p(f, start, 40);
        const x = interpolate(k, [0, 1], [300, 620]);
        const y = interpolate(k, [0, 1], [325, targets[lane].y + 60]);
        return <Abs key={d.i} x={x} y={y - 8} w={16} h={16} style={{ borderRadius: 8, background: targets[lane].c, opacity: k > 0 && k < 1 ? 1 : k >= 1 ? 0 : 0 }} />;
      })}
    </Shell>
  );
};

/* ---------------- 5. Ragas ---------------- */
const D5 = 450;
const Verdict: React.FC<{ v: number | null }> = ({ v }) => (
  <div style={{ width: 54, height: 40, borderRadius: 8, textAlign: "center", lineHeight: "36px", fontFamily: MONO, fontSize: 22, border: `2px ${v === null ? "dashed" : "solid"} ${v === null ? C.line : v ? C.ok : C.bad}`, background: v === null ? "transparent" : v ? C.okSoft : C.badSoft, color: v === null ? C.muted : v ? C.ok : C.bad }}>
    {v === null ? "·" : v}
  </div>
);
const S5: React.FC = () => {
  const f = useCurrentFrame();
  const aK = 1 - p(f, 212, 14);
  const bK = p(f, 226, 16);
  const facts = [
    { t: "필수 사실 ① (원문 구절)", v: 1, at: 60, lens: 0 },
    { t: "필수 사실 ② (원문 구절)", v: 0, at: 105, lens: -1 },
    { t: "필수 사실 ③ (조건 포함)", v: 1, at: 150, lens: 0 },
  ];
  const cur = facts.findIndex((x, i) => f >= x.at - 25 && (i === facts.length - 1 ? f < 190 : f < facts[i + 1].at - 25));
  const lensTarget = cur >= 0 ? (facts[cur].lens === 0 ? [905, 200] : [1050, 300]) : [1120, 380];
  const claims = [
    { t: "주장 1", ok: true, at: 270 },
    { t: "주장 2", ok: true, at: 310 },
    { t: "주장 3", ok: false, at: 350 },
  ];
  return (
    <Shell no={5} title="Ragas가 채점하는 방식" sub="LLM이 문장 단위로 판정 · 노트(answer-eval.md) 기준 계획" dur={D5} caps={[
      [0, "① 필수 사실 판정: 정답표의 필수 사실을 하나씩, 답변이 뒷받침하는지 LLM이 1/0으로 판정"],
      [60, "사실 ①: 답변 구절이 뒷받침 → 1"],
      [105, "사실 ②: 답변에서 찾지 못함 → 0"],
      [150, "사실 ③: 1이 나왔지만, 조건(예: 주택 유형)을 놓친 느슨한 판정일 수 있습니다"],
      [185, "통과 기준(예: 전부 1)은 결과를 보기 전에 내가 정해서 기록합니다"],
      [226, "② Faithfulness: 답변의 주장이 실제 생성 입력 근거에서 나왔는지 봅니다 (환각 검사)"],
      [350, "근거 밖 주장이 섞이면 점수가 떨어집니다. 정답 여부가 아니라 근거 이탈을 보는 지표"],
      [400, "판정 모델·temperature 고정 · 근거 없음 문항 제외 · 판정 호출은 사후 평가 비용"],
    ]}>
      <Abs x={0} y={0} w={1280} h={630} style={{ opacity: aK }}>
        <In f={f} s={5} x={60} y={130} w={660} h={330} style={box()}>
          <div style={{ display: "flex", justifyContent: "space-between" }}>
            <Mono color={C.accent}>statements = 필수 사실 (정답표)</Mono>
            <Mono>LLM 판정</Mono>
          </div>
          {facts.map((x, i) => (
            <div key={x.t} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: 22, padding: "10px 12px", borderRadius: 10, border: `2px solid ${cur === i ? C.accent : C.line}`, background: C.panel2 }}>
              <div style={{ fontSize: 21 }}>{x.t}</div>
              <Verdict v={f >= x.at ? x.v : null} />
            </div>
          ))}
        </In>
        <In f={f} s={15} x={760} y={130} w={460} h={330} style={box()}>
          <Mono color={C.accent}>생성된 답변 (예시)</Mono>
          <div style={{ fontSize: 21, marginTop: 30, lineHeight: 1.6, padding: "4px 6px", borderRadius: 6, background: cur >= 0 && facts[cur].lens === 0 ? C.warnSoft : "transparent" }}>
            연희동은 원문 안내의 규칙을 따릅니다.
          </div>
          <div style={{ marginTop: 6 }}><Mono color={C.accent}>인용 [sdm-01-1]</Mono></div>
          <div style={{ fontSize: 21, marginTop: 24, lineHeight: 1.6 }}>근거는 서대문구 안내 페이지입니다.</div>
        </In>
        <Abs x={lensTarget[0] - 32} y={lensTarget[1] - 32} w={64} h={64} style={{ borderRadius: 32, border: `4px solid ${C.warn}`, opacity: cur >= 0 ? 1 : 0, transition: "none", display: "flex", alignItems: "center", justifyContent: "center", color: C.warn, fontSize: 26, fontWeight: 700 }}>
          {cur >= 0 && facts[cur].lens === -1 ? "?" : ""}
        </Abs>
        <In f={f} s={185} x={60} y={490} w={1160} h={110} style={box(C.bad, C.badSoft)}>
          <div style={{ fontSize: 22 }}>자동 판정 결과: 1 + 0 + 1 = <b style={{ color: C.bad }}>2/3</b></div>
          <div style={{ fontSize: 18, color: C.muted, marginTop: 6 }}>예시 기준(전부 1이어야 충족)이면 미충족 · 기준은 결과 전에 내가 정함</div>
        </In>
      </Abs>
      <Abs x={0} y={0} w={1280} h={630} style={{ opacity: bK }}>
        <Abs x={60} y={130} w={500} h={330} style={box(C.accent)}>
          <Mono color={C.accent}>실제 생성 입력 근거</Mono>
          <div style={{ fontSize: 15, color: C.muted, marginTop: 4 }}>검색 후보 전체가 아니라 모델에 실제로 넣은 것</div>
          {["sdm-01-1 · 연희동 안내 (예시)", "sdm-02-1 · 배출 요일표 (예시)"].map((t, i) => (
            <div key={t} style={{ ...box(C.line, C.panel2), marginTop: 18, fontSize: 19 }}>{t}</div>
          ))}
        </Abs>
        <Abs x={720} y={130} w={500} h={330} style={box()}>
          <Mono color={C.accent}>답변의 주장</Mono>
          {claims.map((c, i) => {
            const k = p(f, c.at, 14);
            return (
              <div key={c.t} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: 22, ...box(k > 0.5 ? (c.ok ? C.ok : C.bad) : C.line, C.panel2) }}>
                <div style={{ fontSize: 20 }}>{c.t}{!c.ok && k > 0.5 ? " · 근거 밖" : ""}</div>
                <div style={{ fontSize: 26, opacity: k, color: c.ok ? C.ok : C.bad }}>{c.ok ? "✓" : "✕"}</div>
              </div>
            );
          })}
        </Abs>
        {[0, 1].map((i) => {
          const k = p(f, claims[i].at - 10, 16);
          const y0 = i === 0 ? 228 : 298, y1 = i === 0 ? 215 : 296;
          return <Abs key={i} x={560} y={(y0 + y1) / 2} w={160 * k} h={3} style={{ background: C.ok }} />;
        })}
        <Abs x={572} y={364} w={140} style={{ opacity: p(f, claims[2].at, 14), color: C.bad, fontSize: 16, textAlign: "center" }}>
          이어지는 근거 없음
        </Abs>
        <In f={f} s={360} x={60} y={490} w={1160} h={110} style={box(C.warn, C.warnSoft)}>
          <div style={{ fontSize: 22 }}>Faithfulness ≈ 근거가 뒷받침한 주장 / 전체 주장 = <b style={{ color: C.warn }}>2/3 (예시)</b></div>
          <div style={{ marginTop: 10, opacity: p(f, 400, 14) }}>
            <Chip color={C.warn} bg={C.warnSoft}>판정 모델·temperature 고정</Chip>
            <Chip color={C.warn} bg={C.warnSoft}>근거 없음 문항 제외</Chip>
            <Chip color={C.warn} bg={C.warnSoft}>판정 호출 = 사후 평가 비용</Chip>
          </div>
        </In>
      </Abs>
    </Shell>
  );
};

/* ---------------- 6. human vs Ragas ---------------- */
const D6 = 270;
const S6: React.FC = () => {
  const f = useCurrentFrame();
  const pairs = [1, 1, 0, 1, 1, 0, 1, 1, 1, 0];
  const human = [1, 1, 0, 1, 0, 0, 1, 1, 1, 1];
  return (
    <Shell no={6} title="자동 점수는 사람 판정을 대체하지 않는다" sub="docs/problem.md · docs/TEAM-SETUP.md" dur={D6} caps={[
      [0, "Ragas 점수는 보조 신호입니다. 최종 지표인 정답 충족·근거 적합은 사람의 원문 검토로 판단합니다"],
      [100, "자동 평가와 사람 채점은 별도로 기록하고, 같은 실행 원본에 연결합니다"],
      [150, "dev셋에서 둘을 나란히 놓고 일치율부터 봅니다. 어긋나는 칸이 판정기의 약점입니다"],
    ]}>
      <In f={f} s={5} x={60} y={130} w={520} h={220} style={box(C.warn, C.warnSoft)}>
        <div style={{ fontSize: 24, fontWeight: 700, color: C.warn }}>Ragas 자동 점수</div>
        <div style={{ marginTop: 18 }}><Chip color={C.warn} bg={C.panel}>필수 사실 판정</Chip><Chip color={C.warn} bg={C.panel}>Faithfulness</Chip></div>
        <div style={{ fontSize: 17, color: C.muted, marginTop: 8 }}>빠르고 반복 가능 · 한국어 조건부 사실에 느슨할 수 있음</div>
      </In>
      <In f={f} s={35} x={700} y={130} w={520} h={220} style={box(C.ok, C.okSoft)}>
        <div style={{ fontSize: 24, fontWeight: 700, color: C.ok }}>사람 판정 (원문 검토)</div>
        <div style={{ marginTop: 18 }}><Chip color={C.ok} bg={C.panel}>정답 충족 /17</Chip><Chip color={C.ok} bg={C.panel}>근거 적합 /17</Chip></div>
        <div style={{ fontSize: 17, color: C.muted, marginTop: 8 }}>최종 지표의 기준</div>
      </In>
      <In f={f} s={60} x={590} y={210} w={100} style={{ textAlign: "center", fontSize: 44, color: C.bad, fontWeight: 700 }}>≠</In>
      <In f={f} s={150} x={60} y={380} w={1160} h={230} style={box()}>
        <Mono color={C.accent}>dev셋 일치율 확인 (예시 10건)</Mono>
        {[["Ragas", pairs], ["사람", human]].map(([lbl, arr], r) => (
          <div key={lbl as string} style={{ display: "flex", alignItems: "center", gap: 10, marginTop: 16 }}>
            <div style={{ width: 80, fontSize: 19, color: C.muted }}>{lbl as string}</div>
            {(arr as number[]).map((v, i) => {
              const mis = pairs[i] !== human[i];
              const show = p(f, 165 + i * 6 + r * 3, 8);
              return (
                <div key={i} style={{ opacity: show, width: 70, height: 40, borderRadius: 8, textAlign: "center", lineHeight: "38px", fontFamily: MONO, fontSize: 20, border: `2px solid ${mis && f > 235 ? C.warn : v ? C.ok : C.bad}`, background: v ? C.okSoft : C.badSoft, color: v ? C.ok : C.bad, boxShadow: mis && f > 235 ? `0 0 0 4px ${C.warnSoft}` : "none" }}>
                  {v}
                </div>
              );
            })}
          </div>
        ))}
        <div style={{ fontSize: 20, marginTop: 16, opacity: p(f, 235, 12) }}>
          일치 8/10 (예시) → 어긋난 2칸을 원문으로 다시 확인하고, 판정기를 얼마나 믿을지 정합니다
        </div>
      </In>
    </Shell>
  );
};

/* ---------------- 7. Langfuse ---------------- */
const D7 = 420;
const X0 = 330, TW = 880;
const S7: React.FC = () => {
  const f = useCurrentFrame();
  const rows: { t: string; s: string; a: number; b: number; c: string; at: number; y: number }[] = [
    { t: "Trace", s: "run_id · question_id · 구성", a: 0, b: 1, c: C.ink, at: 10, y: 120 },
    { t: "지역·조건 해석", s: "구·동 확인", a: 0, b: 0.12, c: C.lane, at: 30, y: 166 },
    { t: "질문 다듬기", s: "C+리라이트 구성만", a: 0.12, b: 0.25, c: C.lane, at: 50, y: 212 },
    { t: "A/B/C 검색", s: "후보·점수·순위", a: 0.25, b: 0.45, c: C.accent, at: 70, y: 258 },
    { t: "답변 생성", s: "CallbackHandler → 토큰", a: 0.45, b: 1, c: C.ok, at: 90, y: 304 },
  ];
  const usageOn = f >= 240;
  const scoreK = p(f, 285, 25);
  return (
    <Shell no={7} title="Langfuse: 한 요청을 한 줄로 잇는다" sub="docs/architecture.md (src/observability/) · 노트 기준 API" dur={D7} caps={[
      [0, "요청 하나가 Trace 하나. run_id·question_id·구성으로 묶어 실행 원본과 연결합니다"],
      [90, "생성 호출은 CallbackHandler가 모델·토큰·지연을 자동 기록합니다"],
      [170, "Ragas 판정은 서비스 응답이 끝난 뒤의 사후 평가입니다. 시간과 비용을 따로 셉니다"],
      [210, "판정 호출은 콜백 밖이라 토큰이 비어 있습니다. Langfuse는 토큰을 추정하지 않습니다"],
      [240, "usage_details를 직접 넣어야 평가 비용이 보입니다"],
      [285, "create_score(trace_id=...)로 Ragas 점수를 원래 Trace에 붙입니다"],
      [345, "서비스 응답 시간·비용과 사후 평가 시간·비용은 분리해서 보고합니다"],
    ]}>
      {rows.map((r) => (
        <React.Fragment key={r.t}>
          <In f={f} s={r.at} x={60} y={r.y} w={260}>
            <div style={{ fontSize: 19, fontWeight: 700 }}>{r.t}</div>
            <Mono size={13}>{r.s}</Mono>
          </In>
          <Abs x={X0 + TW * r.a} y={r.y + 4} w={TW * (r.b - r.a)} h={30} style={{ background: r.c, opacity: r.t === "Trace" ? 0.85 : 1, borderRadius: 7, transformOrigin: "0 50%", transform: `scaleX(${p(f, r.at, 26)})` }} />
        </React.Fragment>
      ))}
      <In f={f} s={110} x={X0 + TW * 0.55} y={342}>
        <span style={{ fontFamily: MONO, fontSize: 15, padding: "4px 10px", border: `1.5px solid ${C.ok}`, borderRadius: 6, color: C.ok, background: C.okSoft }}>입력·출력 토큰 자동 기록 (예시 값 생략)</span>
      </In>
      <In f={f} s={170} x={60} y={392} w={1160}>
        <div style={{ borderTop: `2px dashed ${C.warn}`, paddingTop: 6, fontSize: 16, color: C.warn }}>사후 평가 — 서비스 응답과 분리</div>
      </In>
      <In f={f} s={190} x={60} y={430} w={260}>
        <div style={{ fontSize: 19, fontWeight: 700 }}>Ragas 판정 호출</div>
        <Mono size={13}>evaluator 태그</Mono>
      </In>
      <Abs x={X0} y={434} w={TW * 0.35} h={30} style={{ border: `2px dashed ${C.warn}`, borderRadius: 7, transformOrigin: "0 50%", transform: `scaleX(${p(f, 190, 24)})` }} />
      <In f={f} s={210} x={X0 + TW * 0.38} y={434}>
        <span style={{ fontFamily: MONO, fontSize: 15, padding: "4px 10px", borderRadius: 6, border: `1.5px solid ${usageOn ? C.ok : C.bad}`, color: usageOn ? C.ok : C.bad, background: usageOn ? C.okSoft : C.badSoft }}>
          {usageOn ? "usage_details 직접 입력 ✓" : "토큰 ? (콜백 밖 · 추정 안 함)"}
        </span>
      </In>
      <Abs x={X0 + 20} y={interpolate(scoreK, [0, 1], [480, 122])} style={{ opacity: f >= 285 ? 1 : 0 }}>
        <Chip>필수 사실 2/3</Chip><Chip>Faithfulness 0.67</Chip><Chip>상태 규칙 ✓</Chip>
        <span style={{ fontFamily: MONO, fontSize: 13, color: C.muted }}>예시 · create_score(trace_id)</span>
      </Abs>
      <In f={f} s={345} x={60} y={510} w={1160} h={110} style={{ display: "flex", gap: 24 }}>
        {[["서비스 응답", "사용자가 기다린 시간·비용", C.ok], ["사후 평가", "Ragas 판정 시간·비용", C.warn]].map(([t, s, c]) => (
          <div key={t} style={{ flex: 1, ...box(c as string, C.panel) }}>
            <div style={{ fontSize: 21, fontWeight: 700, color: c as string }}>{t}</div>
            <div style={{ fontSize: 17, color: C.muted, marginTop: 4 }}>{s} · 산출 근거(사용량·호출 수) 함께</div>
          </div>
        ))}
      </In>
    </Shell>
  );
};

/* ---------------- 8. comparison ---------------- */
const D8 = 270;
const S8: React.FC = () => {
  const f = useCurrentFrame();
  const cols = [
    { t: "Hit@5 /17", who: "이명지", mine: false },
    { t: "정답 충족 /17", who: "사람 + Ragas 보조", mine: true },
    { t: "근거 적합 /17", who: "사람 + Ragas 보조", mine: true },
    { t: "근거 없음 /3", who: "상태 규칙", mine: true },
    { t: "시간·비용", who: "Langfuse", mine: true },
  ];
  return (
    <Shell no={8} title="80건을 같은 기준으로 비교한다" sub="docs/problem.md 지표와 실패 기록" dur={D8} caps={[
      [0, "4개 구성을 같은 지표로 비교합니다. 강조된 열이 내 평가·추적이 채우는 칸"],
      [110, "목표값은 결과를 보기 전에 기록합니다. 품질을 먼저 보고, 비용은 산출 근거와 함께"],
      [180, "실패는 검색 누락 · 순위 실패 · 생성 오류 · 잘못된 인용 · 근거 없음 대응 실패로 나눕니다"],
    ]}>
      <In f={f} s={5} x={60} y={130} w={1160} h={330} style={box()}>
        <div style={{ display: "grid", gridTemplateColumns: "170px repeat(5, 1fr)", gap: 8 }}>
          <div />
          {cols.map((c, i) => (
            <div key={c.t} style={{ opacity: p(f, 15 + i * 8, 12), padding: "8px 6px", borderRadius: 8, background: c.mine ? C.accentSoft : C.panel2, border: `1.5px solid ${c.mine ? C.accent : C.line}` }}>
              <div style={{ fontSize: 18, fontWeight: 700, color: c.mine ? C.ink : C.muted }}>{c.t}</div>
              <div style={{ fontSize: 14, color: c.mine ? C.accent : C.muted }}>{c.who}</div>
            </div>
          ))}
          {CONF.map((r, ri) => (
            <React.Fragment key={r}>
              <div style={{ fontSize: 18, color: C.muted, padding: "12px 0", opacity: p(f, 50 + ri * 8, 12) }}>{r}</div>
              {cols.map((c, ci) => (
                <div key={ci} style={{ opacity: p(f, 60 + ri * 8 + ci * 3, 10), borderRadius: 8, border: `1px dashed ${C.line}`, textAlign: "center", lineHeight: "44px", fontFamily: MONO, fontSize: 16, color: C.muted }}>
                  실행 후
                </div>
              ))}
            </React.Fragment>
          ))}
        </div>
      </In>
      <In f={f} s={110} x={60} y={480} w={1160} style={{ display: "flex", gap: 16 }}>
        {["목표값은 결과 전에 기록", "품질 먼저 · 비용은 근거와 함께", "원본은 덮어쓰지 않기", "test셋은 최종 비교에만"].map((t) => (
          <div key={t} style={{ flex: 1, ...box(C.accent, C.accentSoft), fontSize: 18, textAlign: "center" }}>{t}</div>
        ))}
      </In>
    </Shell>
  );
};

/* ---------------- timeline ---------------- */
const SCENES: [React.FC, number][] = [
  [S1, D1], [S2, D2], [S3, D3], [S4, D4], [S5, D5], [S6, D6], [S7, D7], [S8, D8],
];
export const TOTAL_FRAMES = SCENES.reduce((a, [, d]) => a + d, 0);

export const EvalFlow: React.FC = () => {
  let from = 0;
  return (
    <AbsoluteFill style={{ background: C.bg }}>
      {SCENES.map(([Comp, d], i) => {
        const el = (
          <Sequence key={i} from={from} durationInFrames={d}>
            <Comp />
          </Sequence>
        );
        from += d;
        return el;
      })}
    </AbsoluteFill>
  );
};
