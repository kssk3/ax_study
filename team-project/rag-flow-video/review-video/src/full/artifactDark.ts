// @ts-nocheck
// GENERATED from src/rag/artifact.ts with scope renames (마포구→송파구, mp-→sp-, 나→강성수).
// Extracted verbatim from the artifact 'RAG 답변·평가 흐름' (scenes 1-6 + helpers) by a script;
// only the engine (tabs/buttons/timer) was left out and `stage` became a parameter.
export const ARTIFACT_CSS = "\n/* Layout: one fixed 880x460 stage scaled to fit, scene tabs above, narration + takeaways below. Recycling-sort palette: teal accent, semantic pass/fail/pending. */\n:root {\n  --bg: #f2f5f4; --surface: #ffffff; --ink: #16201c; --muted: #5a6964; --line: #d3dcd8;\n  --accent: #17695a; --accent-soft: #dcefe9; --ok: #1d8a4e; --ok-soft: #def3e6;\n  --bad: #c03d2a; --bad-soft: #fbe3de; --warn: #a96d12; --warn-soft: #f8ecd6; --idle: #e8edeb;\n  --font-body: \"IBM Plex Sans KR\", \"Apple SD Gothic Neo\", \"Malgun Gothic\", system-ui, sans-serif;\n  --font-mono: \"IBM Plex Mono\", ui-monospace, \"SFMono-Regular\", Menlo, monospace;\n}\n@media (prefers-color-scheme: dark) { :root:not([data-theme=\"light\"]) {\n  --bg: #0e1412; --surface: #17201d; --ink: #e4ece8; --muted: #98a7a1; --line: #2c3833;\n  --accent: #55b9a0; --accent-soft: #1d3530; --ok: #4fc47f; --ok-soft: #173326;\n  --bad: #ef6b56; --bad-soft: #3a1f1a; --warn: #e2a843; --warn-soft: #382c16; --idle: #222c28; color-scheme: dark } }\n:root[data-theme=\"dark\"] {\n  --bg: #0e1412; --surface: #17201d; --ink: #e4ece8; --muted: #98a7a1; --line: #2c3833;\n  --accent: #55b9a0; --accent-soft: #1d3530; --ok: #4fc47f; --ok-soft: #173326;\n  --bad: #ef6b56; --bad-soft: #3a1f1a; --warn: #e2a843; --warn-soft: #382c16; --idle: #222c28; color-scheme: dark }\n\nbody { background: var(--bg); color: var(--ink); font-family: var(--font-body); font-size: 15px; line-height: 1.6; }\n.page { max-width: 960px; margin: 0 auto; padding-block: 28px 48px;\n  padding-left: max(16px, env(safe-area-inset-left, 0px)); padding-right: max(16px, env(safe-area-inset-right, 0px));\n  display: grid; gap: 18px; }\nheader h1 { font-size: 26px; font-weight: 700; margin: 0; letter-spacing: -0.01em; text-wrap: balance; }\nheader p { margin: 4px 0 0; color: var(--muted); max-width: 65ch; }\n\n.tabs { display: grid; grid-template-columns: repeat(6, minmax(0, 1fr)); gap: 6px; }\n.tab { font: inherit; text-align: left; border: 1px solid var(--line); background: var(--surface); color: var(--ink);\n  border-radius: 8px; padding: 8px 10px; cursor: pointer; display: grid; gap: 2px; min-width: 0; }\n.tab b { font-family: var(--font-mono); font-size: 12px; color: var(--muted); font-weight: 500; }\n.tab span { font-size: 13px; font-weight: 600; line-height: 1.3; }\n.tab[aria-selected=\"true\"] { border-color: var(--accent); background: var(--accent-soft); }\n.tab[aria-selected=\"true\"] b { color: var(--accent); }\n@media (max-width: 640px) { .tabs { grid-template-columns: repeat(3, minmax(0, 1fr)); } }\n\n.bar { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; }\n.btn { font: inherit; font-size: 14px; border: 1px solid var(--line); background: var(--surface); color: var(--ink);\n  border-radius: 999px; padding: 6px 14px; cursor: pointer; }\n.btn.primary { background: var(--accent); border-color: var(--accent); color: var(--surface); font-weight: 600; }\n.btn:disabled { opacity: .4; cursor: default; }\n.btn:focus-visible, .tab:focus-visible, .chip-btn:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }\n.dots { display: flex; gap: 4px; margin-left: auto; flex-wrap: wrap; }\n.dot { width: 8px; height: 8px; border-radius: 50%; background: var(--line); }\n.dot.on { background: var(--accent); }\n.options { display: flex; flex-wrap: wrap; gap: 6px; align-items: center; font-size: 13px; color: var(--muted); }\n.chip-btn { font: inherit; font-size: 13px; border: 1px solid var(--line); background: var(--surface); color: var(--ink);\n  border-radius: 6px; padding: 4px 10px; cursor: pointer; }\n.chip-btn[aria-pressed=\"true\"] { border-color: var(--accent); color: var(--accent); font-weight: 600; }\n\n.stage-wrap { overflow-x: auto; border: 1px solid var(--line); border-radius: 12px; background: var(--surface); }\n.sizer { position: relative; }\n.stage { position: absolute; left: 0; top: 0; width: 880px; height: 460px; transform-origin: 0 0; overflow: hidden; }\n\n.caption { border-left: 3px solid var(--accent); padding: 8px 14px; background: var(--surface); border-radius: 0 8px 8px 0;\n  font-size: 16px; min-height: 3.2em; }\n.caption small { display: block; font-family: var(--font-mono); font-size: 12px; color: var(--muted); }\n.keys { display: grid; gap: 6px; }\n.keys h2 { font-size: 14px; margin: 0; color: var(--muted); font-weight: 600; letter-spacing: .04em; }\n.keys ul { margin: 0; padding-left: 20px; display: grid; gap: 4px; max-width: 70ch; }\nfooter { font-size: 13px; color: var(--muted); }\n\n/* ---------- stage elements ---------- */\n.k { position: absolute; box-sizing: border-box; font-size: 13px; line-height: 1.35;\n  transition: left .65s ease, top .65s ease, opacity .5s ease, transform .5s ease, background-color .4s, border-color .4s, color .4s, box-shadow .4s; }\n.no-anim .k, .no-anim .k * { transition: none !important; }\n.card { background: var(--surface); border: 1px solid var(--line); border-radius: 8px; padding: 7px 10px; }\n.cid { font-family: var(--font-mono); font-size: 12px; color: var(--muted); }\n.ct { font-weight: 600; font-size: 13px; }\n.tag { position: absolute; right: 8px; top: 6px; font-size: 11px; padding: 0 6px; border-radius: 4px; background: var(--idle); color: var(--muted); }\n.tag.sdm { background: var(--accent-soft); color: var(--accent); }\n.score { position: absolute; right: 8px; bottom: 6px; font-family: var(--font-mono); font-size: 11px; color: var(--accent); opacity: 0; transition: opacity .4s; }\n.card.showscore .score { opacity: 1; }\n.card.hl { border-color: var(--accent); box-shadow: 0 0 0 2px var(--accent-soft); }\n.card.gray { background: var(--idle); }\n.card.gray .ct { color: var(--muted); }\n.box { border: 1.5px dashed var(--line); border-radius: 12px; }\n.box .lbl, .panel .lbl { position: absolute; left: 12px; top: 6px; font-size: 12px; font-weight: 600; color: var(--muted); }\n.box.accent { border-color: var(--accent); }\n.box.accent .lbl { color: var(--accent); }\n.panel { background: var(--bg); border: 1px solid var(--line); border-radius: 12px; }\n.bubble { background: var(--ink); color: var(--surface); border-radius: 14px 14px 14px 4px; padding: 10px 14px; font-size: 14px; font-weight: 500; }\n.bubble .d { font-family: var(--font-mono); font-size: 12px; opacity: .75; margin-left: 8px; }\n.arrow.tiny { font-size: 11px; white-space: nowrap; }\n.arrow { font-size: 13px; color: var(--accent); font-weight: 600; text-align: center; }\n.hide { opacity: 0 !important; pointer-events: none; }\n.dim { opacity: .18; }\n\n.gate { background: var(--surface); border: 2px solid var(--line); border-radius: 10px; text-align: center; padding: 10px 6px; font-weight: 600; }\n.gate .mark { display: block; font-family: var(--font-mono); font-size: 13px; color: var(--muted); font-weight: 500; margin-top: 4px; }\n.gate.pass { border-color: var(--ok); background: var(--ok-soft); }\n.gate.pass .mark { color: var(--ok); }\n.gate.stop { border-color: var(--bad); background: var(--bad-soft); }\n.gate.stop .mark { color: var(--bad); }\n.road { height: 0; border-top: 2px dashed var(--line); }\n.drop { width: 0; border-left: 2px dashed var(--line); }\n.badge { background: var(--idle); border: 1.5px solid var(--line); border-radius: 10px; padding: 8px 4px; text-align: center; color: var(--muted); }\n.badge code, .mono { font-family: var(--font-mono); font-size: 12px; }\n.badge .st { display: block; font-family: var(--font-mono); font-size: 10.5px; font-weight: 500; overflow-wrap: anywhere; }\n.badge .ds { display: block; font-size: 12px; margin-top: 4px; }\n.badge.lit { color: var(--ink); background: var(--warn-soft); border-color: var(--warn); box-shadow: 0 6px 18px -8px var(--warn); }\n.badge.lit.err { background: var(--bad-soft); border-color: var(--bad); box-shadow: 0 6px 18px -8px var(--bad); }\n.badge.lit.good { background: var(--ok-soft); border-color: var(--ok); box-shadow: 0 6px 18px -8px var(--ok); }\n.bundle { background: var(--surface); border: 2px solid var(--accent); border-radius: 10px; text-align: center; padding: 8px 4px; font-weight: 600; font-size: 13px; z-index: 5; }\n.bundle .mini { display: flex; gap: 3px; justify-content: center; margin-bottom: 4px; }\n.bundle .mini i { width: 16px; height: 20px; border-radius: 3px; background: var(--accent-soft); border: 1px solid var(--accent); }\n.bundle.empty { border-style: dashed; color: var(--muted); }\n\n.cite { font-family: var(--font-mono); font-size: 12px; border-radius: 6px; padding: 3px 8px; border: 1.5px solid var(--line); background: var(--surface); text-align: center; }\n.cite.ok, .card.ok { border-color: var(--ok); background: var(--ok-soft); }\n.cite.bad { border-color: var(--bad); background: var(--bad-soft); color: var(--bad); animation: shake .5s 1; }\n@keyframes shake { 0%,100% { transform: translateX(0) } 25% { transform: translateX(-5px) } 75% { transform: translateX(5px) } }\n.sent { font-size: 14px; }\n.svg { position: absolute; left: 0; top: 0; width: 880px; height: 460px; pointer-events: none; }\n.svg path { fill: none; stroke-width: 2; stroke-dasharray: 1; stroke-dashoffset: 1; transition: stroke-dashoffset .7s ease; }\n.svg path.on { stroke-dashoffset: 0; }\n.svg .okl { stroke: var(--ok); }\n.svg .badl { stroke: var(--bad); stroke-dasharray: 1; }\n.xmark { color: var(--bad); font-size: 22px; font-weight: 700; }\n.counter { font-family: var(--font-mono); font-size: 13px; text-align: right; color: var(--muted); }\n.counter b { color: var(--ink); }\n.note { background: var(--warn-soft); border: 1px solid var(--warn); border-radius: 8px; padding: 8px 10px; font-size: 12.5px; }\n\n.check { background: var(--surface); border: 2px solid var(--line); border-radius: 10px; padding: 8px; text-align: center; font-weight: 600; }\n.check.cur { border-color: var(--accent); }\n.ans { font-size: 12px; font-weight: 700; border-radius: 999px; padding: 2px 10px; text-align: center; }\n.ans.yes { background: var(--ok-soft); color: var(--ok); }\n.ans.no { background: var(--bad-soft); color: var(--bad); }\n.bin { border: 2px solid var(--line); border-top-width: 6px; border-radius: 4px 4px 12px 12px; background: var(--bg); text-align: center; padding-top: 6px; }\n.bin .bt { font-weight: 700; font-size: 14px; }\n.bin .bo { position: absolute; left: 0; right: 0; bottom: 6px; font-size: 11.5px; color: var(--muted); }\n.bin.lit { border-color: var(--bad); }\n.qcard { background: var(--surface); border: 1.5px solid var(--ink); border-radius: 6px; text-align: center; font-family: var(--font-mono); font-size: 12px; padding: 9px 4px; z-index: 5; }\n\n.fact { background: var(--surface); border: 1px solid var(--line); border-radius: 8px; padding: 6px 10px; font-size: 13.5px; }\n.fact.cur { border-color: var(--accent); box-shadow: 0 0 0 2px var(--accent-soft); }\n.cell { border: 1.5px dashed var(--line); border-radius: 6px; text-align: center; font-family: var(--font-mono); font-size: 15px; font-weight: 500; padding-top: 4px; color: var(--muted); }\n.cell.one { border-style: solid; border-color: var(--ok); background: var(--ok-soft); color: var(--ok); }\n.cell.zero { border-style: solid; border-color: var(--bad); background: var(--bad-soft); color: var(--bad); }\n.cell.flash { animation: flash 1s 2; }\n@keyframes flash { 50% { box-shadow: 0 0 0 4px var(--warn); } }\n.span { border-radius: 4px; padding: 2px 4px; font-size: 14px; }\n.span.hl { background: var(--warn-soft); box-shadow: inset 0 -2px 0 var(--warn); }\n.lens { width: 46px; height: 46px; border-radius: 50%; border: 3px solid var(--warn); background: color-mix(in srgb, var(--warn-soft) 60%, transparent); z-index: 6; display: grid; place-items: center; font-weight: 700; color: var(--warn); }\n.colh { font-size: 12px; font-weight: 600; color: var(--muted); text-align: center; }\n.result { background: var(--surface); border: 1px solid var(--line); border-radius: 8px; padding: 10px 14px; font-size: 14px; }\n.result b { color: var(--bad); }\n.pill { font-size: 12px; border-radius: 999px; padding: 3px 10px; border: 1px solid var(--accent); color: var(--accent); background: var(--accent-soft); white-space: nowrap; }\n\n.rowlbl { font-size: 13px; font-weight: 600; }\n.rowlbl small { display: block; font-family: var(--font-mono); font-size: 11px; color: var(--muted); font-weight: 400; }\n.wbar { height: 28px; border-radius: 6px; transform-origin: 0 50%; transform: scaleX(0); transition: transform .8s ease, opacity .4s; }\n.wbar.on { transform: scaleX(1); }\n.wbar.trace { background: var(--ink); opacity: .85; }\n.wbar.span1 { background: var(--accent); }\n.wbar.gen { background: var(--ok); }\n.wbar.judge { background: transparent; border: 2px dashed var(--warn); }\n.tok { font-family: var(--font-mono); font-size: 12px; border-radius: 6px; padding: 4px 8px; border: 1px solid var(--line); background: var(--surface); white-space: nowrap; }\n.tok.miss { border-color: var(--bad); color: var(--bad); background: var(--bad-soft); }\n.tok.fill { border-color: var(--ok); color: var(--ok); background: var(--ok-soft); }\n.sc { font-size: 12.5px; border-radius: 6px; padding: 4px 10px; background: var(--accent-soft); color: var(--accent); border: 1px solid var(--accent); font-weight: 600; white-space: nowrap; }\n.cmp { font-size: 12.5px; }\n.cmp .h { font-weight: 700; margin-bottom: 6px; }\n.cmp .r { display: grid; grid-template-columns: 36px 1fr; gap: 6px; align-items: center; margin-bottom: 5px; color: var(--muted); }\n.cmp .r i { display: block; height: 12px; border-radius: 3px; transform-origin: 0 50%; transition: transform .8s ease; }\n.cmp .q i { background: var(--ok); }\n.cmp .c i { background: var(--warn); }\n\n@media (prefers-reduced-motion: reduce) { .k, .k *, .svg path, .wbar, .cmp i { transition: none !important; animation: none !important; } }\n";

export function makeScenes(stage) {
const W = 880, H = 460;
function el(cls, html, parent, tag) {
  const e = document.createElement(tag || 'div');
  if (cls) e.className = cls;
  if (html != null) e.innerHTML = html;
  (parent || stage).appendChild(e);
  return e;
}
function at(e, x, y, w, h) {
  e.style.left = x + 'px'; e.style.top = y + 'px';
  if (w != null) e.style.width = w + 'px';
  if (h != null) e.style.height = h + 'px';
  return e;
}
function tog(e, c, on) { e.classList.toggle(c, !!on); }
function kel(cls, html, x, y, w, h) { return at(el('k ' + cls, html), x, y, w, h); }

/* ---------------- Scene 1: retrieval ---------------- */
const S1 = [
  { id: 'sdm-01-1', d: '서대문구', t: '연희동 생활쓰레기', score: '0.91', rank: 1 },
  { id: 'sp-01-1', d: '송파구', t: '생활쓰레기 배출 시간' },
  { id: 'sdm-02-1', d: '서대문구', t: '신촌동 생활쓰레기', score: '0.87', rank: 2 },
  { id: 'item-01', d: '공통 품목', t: '페트병 분리 방법' },
  { id: 'ep-01-1', d: '은평구', t: '생활쓰레기 요일' },
  { id: 'sdm-05-1', d: '서대문구', t: '재활용 요일표', score: '0.80', rank: 3 },
  { id: 'sp-02-1', d: '송파구', t: '적용 기간 안내' },
  { id: 'sdm-03-1', d: '서대문구', t: '음식물 배출 안내', score: '0.74', rank: 4 },
  { id: 'item-02', d: '공통 품목', t: '종이팩 분리 방법' },
  { id: 'ep-02-1', d: '은평구', t: '대형폐기물 신고' },
  { id: 'sdm-04-1', d: '서대문구', t: '대형폐기물 신고', score: '0.62', rank: 5 },
  { id: 'sp-03-1', d: '송파구', t: '음식물 배출 안내' },
];
const scene1 = {
  short: '검색: 후보 걸러내기',
  keys: [
    '검색은 이명지 님 담당이고, 내 파트는 이 결과를 받는 쪽입니다.',
    '평가 기록에는 상위 5개, 생성기와 화면에는 상위 3개가 갑니다. Hit@5는 상위 5개 기준입니다.',
    '구 규칙 질문에는 선택한 구의 근거만 씁니다. 공통 품목 자료로 구별 일정을 확정하지 않습니다.',
    '검색 점수는 질의 관련도입니다. 안내가 사실일 확률로 읽지 않습니다.',
  ],
  captions() { return [
    '원문은 청크 카드로 저장되어 있습니다. 카드마다 자치구, 조건, 원문 URL이 붙어 있습니다.',
    '질문이 자치구와 함께 들어옵니다. district = 서대문구.',
    '구 규칙 질문이므로 서대문구 카드만 남깁니다. 다른 구와 공통 품목 카드는 쓰지 않습니다.',
    '남은 카드를 점수 순으로 줄 세우고, 평가용으로 상위 5개까지 기록합니다.',
    '상위 3개만 생성기로 갑니다. 4·5위는 생성과 화면에는 안 가지만 Hit@5 계산에는 쓰입니다.',
  ]; },
  build() {
    const r = {};
    r.q = kel('bubble', '서대문구인데 생활쓰레기 언제 내놓나요?<span class="d">district: 서대문구</span>', 24, 18);
    r.left = kel('box', '<span class="lbl">평가용 top5 기록 (Hit@5)</span>', 24, 72, 220, 348);
    r.right = kel('box accent', '<span class="lbl">생성기로 전달 · 최대 3개</span>', 508, 96, 220, 230);
    r.arrow = kel('arrow', '상위 3개 →', 280, 190, 190);
    r.gen = kel('bundle', '생성기<br><span class="mono">내 파트</span>', 760, 176, 96, 64);
    r.cards = S1.map((c) => {
      const e = kel('card', `<div class="cid">${c.id}</div><span class="tag ${c.d === '서대문구' ? 'sdm' : ''}">${c.d}</span><div class="ct">${c.t}</div>` +
        (c.rank ? `<span class="score">${c.rank}위 · ${c.score}</span>` : ''), 0, 0, 196, 58);
      return { c, e };
    });
    return r;
  },
  show(i, r) {
    tog(r.q, 'hide', i < 1);
    tog(r.left, 'hide', i < 3);
    tog(r.right, 'hide', i < 4); tog(r.arrow, 'hide', i < 4); tog(r.gen, 'hide', i < 4);
    r.cards.forEach(({ c, e }, n) => {
      const gx = 24 + (n % 4) * 212, gy = 96 + Math.floor(n / 4) * 76;
      const sdm = c.d === '서대문구';
      e.classList.remove('dim', 'hide', 'hl', 'gray', 'showscore');
      if (!sdm) {
        at(e, gx, gy);
        if (i === 2) e.classList.add('dim');
        if (i >= 3) e.classList.add('hide');
        return;
      }
      if (i < 3) { at(e, gx, gy); if (i === 2) e.classList.add('hl'); return; }
      e.classList.add('showscore');
      const lx = 36, ly = 104 + (c.rank - 1) * 62;
      if (i === 3) { at(e, lx, ly); return; }
      if (c.rank <= 3) at(e, 520, 128 + (c.rank - 1) * 64);
      else { at(e, lx, ly); e.classList.add('gray'); }
    });
  },
};

/* ---------------- Scene 2: generator gates ---------------- */
const GATES = ['후보 있나?', '조건 충분?', '충돌 없나?', 'GPT 생성 성공?'];
const GX = [180, 330, 480, 630];
const OUT = [
  { st: 'insufficient_evidence', ds: '후보 0개 · 확인된 자료 없음', kind: '' },
  { st: 'needs_clarification', ds: '동을 알아야 답함<br><code>required_fields: ["dong"]</code>', kind: '' },
  { st: 'insufficient_evidence', ds: '알려줘도 안 풀리는 충돌 (송파구 기간 중첩)', kind: '' },
  { st: 'error', ds: '호출·출력 처리 실패 · 보류 성공 아님', kind: 'err' },
];
const SCEN = [
  { id: 'empty', label: '후보 0개', stop: 0 },
  { id: 'nodong', label: '서대문구, 동 정보 없음', stop: 1 },
  { id: 'conflict', label: '송파구 기간 충돌', stop: 2 },
  { id: 'fail', label: 'GPT 호출 실패', stop: 3 },
  { id: 'pass', label: '모두 통과', stop: 4 },
];
const scene2 = {
  short: '생성기: 상태 판단',
  options: { label: '시나리오', choices: SCEN, def: 'nodong' },
  keys: [
    '관문에 걸리면 그 자리에서 상태가 정해집니다. 모든 관문을 통과해야 answered입니다.',
    'needs_clarification은 사용자가 알려 주면 풀리는 문제, insufficient_evidence는 알려 줘도 자료가 없거나 충돌하는 문제입니다.',
    'error는 실패입니다. 평가에서 올바른 보류로 세지 않습니다.',
    '이 순서는 문서의 상태 정의를 풀어 쓴 것입니다. 판단을 생성기와 chat/ask.py 중 어디서 할지는 양석호 님과 합의가 필요합니다.',
  ],
  scen(o) { return SCEN.find((s) => s.id === o) || SCEN[1]; },
  captions(o) {
    const s = this.scen(o), k = s.stop, c = [];
    c.push(k === 0 ? '후보 묶음이 생성기에 도착합니다. 이번에는 검색 결과가 비어 있습니다.' : '후보 묶음(최대 3개)이 질문·구·동·주택 유형과 함께 생성기에 도착합니다.');
    const last = Math.min(k, 3);
    for (let j = 0; j <= last; j++) {
      if (j < k) c.push(`관문 "${GATES[j]}" → 통과`);
      else c.push(`관문 "${GATES[j]}" → 걸림. 여기서 상태가 정해집니다.`);
    }
    if (k < 4) c.push(`결과: ${OUT[k].st}. ${OUT[k].ds.replace(/<[^>]+>/g, ' ')}`);
    else c.push('모든 관문 통과 → answered. 근거만으로 답하고 인용 ID를 붙입니다. 다음은 인용 검증(장면 3)입니다.');
    return c;
  },
  build(o) {
    const r = { gates: [], badges: [], drops: [] };
    kel('road', '', 40, 214, 800);
    GATES.forEach((g, j) => {
      r.drops.push(kel('drop', '', GX[j] + 60, 214, null, 96));
      r.gates.push(kel('gate', `${g}<span class="mark">대기</span>`, GX[j], 60, 120, 76));
      r.badges.push(kel('badge', `<span class="st">${OUT[j].st}</span><span class="ds">${OUT[j].ds}</span>`, GX[j] - 13, 310, 146, 118));
    });
    r.end = kel('badge', '<span class="st">answered</span><span class="ds">근거만 인용</span>', 770, 60, 96, 76);
    const empty = this.scen(o).stop === 0;
    r.bundle = kel('bundle' + (empty ? ' empty' : ''), empty ? '<div class="mini"></div>후보 0개' : '<div class="mini"><i></i><i></i><i></i></div>후보 3개', 30, 182, 104, 64);
    return r;
  },
  show(i, r, o) {
    const k = this.scen(o).stop;
    let x = 30, y = 182, op = 1;
    if (i >= 1 && i <= Math.min(k, 3) + 1) x = GX[i - 1] + 8;
    if (k < 4 && i === k + 2) { x = GX[k] + 8; y = 330; op = 0; }
    if (k === 4 && i === 5) { x = 766; y = 160; }
    at(r.bundle, x, y); r.bundle.style.opacity = op;
    r.gates.forEach((g, j) => {
      const pass = j < k && i >= j + 1, stop = j === k && i >= k + 1;
      tog(g, 'pass', pass); tog(g, 'stop', stop);
      g.querySelector('.mark').textContent = pass ? '✓ 통과' : stop ? '✕ 걸림' : '대기';
    });
    r.badges.forEach((b, j) => { const lit = j === k && i >= k + 2; tog(b, 'lit', lit); tog(b, OUT[j].kind || 'x', lit && OUT[j].kind); });
    tog(r.end, 'lit', k === 4 && i >= 5); tog(r.end, 'good', k === 4 && i >= 5);
  },
};

/* ---------------- Scene 3: citation check ---------------- */
const scene3 = {
  short: '인용 검증',
  keys: [
    'candidates는 검색이 가져온 후보 전부, sources는 답변에 실제로 쓴 근거입니다. 둘을 나눠야 인용 실패가 보입니다.',
    '모델이 붙인 인용 ID나 URL은 그대로 믿지 않습니다. 받은 후보에 있는지, 선택한 구의 청크인지 코드로 확인합니다.',
    '검증에 실패한 인용을 어떻게 처리할지(재생성, 문장 제거, 보류)는 아직 팀 합의 전입니다.',
  ],
  captions() { return [
    '모델이 답변 문장마다 인용 ID를 붙여 돌려줍니다. 아직 검증 전입니다.',
    'sdm-01-1: 받은 후보 목록에 있고 서대문구 청크입니다 → 통과.',
    'sp-02-1: 후보 목록에 없는 ID(송파구 청크)입니다 → 통과 못 함. 모델이 만든 ID를 그대로 쓰지 않습니다.',
    '검증을 통과한 근거만 sources에 들어갑니다. candidates는 3개 그대로, sources는 1개입니다.',
    '실패한 인용의 처리 방식은 팀 합의 사항입니다. 평가에서는 인용 적합 실패로 집계합니다.',
  ]; },
  build() {
    const r = {};
    kel('panel', '<span class="lbl">생성된 답변 (예시)</span>', 24, 24, 450, 200);
    kel('sent', '예시 자료에서 연희동에는 규칙 A가 적용됩니다.', 40, 70, 290);
    kel('sent', '배출 시간은 저녁 시간대입니다.', 40, 140, 290);
    r.c1 = kel('cite', 'sdm-01-1', 346, 70, 110, 28);
    r.c2 = kel('cite', 'sp-02-1', 346, 140, 110, 28);
    kel('panel', '<span class="lbl">candidates · 검색 후보 3개</span>', 580, 24, 276, 236);
    const C = [['sdm-01-1', '연희동 생활쓰레기'], ['sdm-02-1', '신촌동 생활쓰레기'], ['sdm-05-1', '재활용 요일표']];
    r.cards = C.map((c, n) => kel('card', `<div class="cid">${c[0]}</div><span class="tag sdm">서대문구</span><div class="ct">${c[1]}</div>`, 594, 58 + n * 64, 248, 56));
    const svg = el('svg', null, stage, 'div');
    svg.innerHTML = '<svg viewBox="0 0 880 460" width="880" height="460"><path id="l1" class="okl" pathLength="1" d="M456 84 C 520 84, 530 86, 594 86"/><path id="l2" class="badl" pathLength="1" d="M456 154 C 500 154, 520 176, 548 178"/></svg>';
    r.l1 = svg.querySelector('#l1'); r.l2 = svg.querySelector('#l2');
    r.x = kel('xmark', '✕', 552, 162);
    r.xl = kel('mono', '후보에 없음', 494, 204);
    kel('panel', '<span class="lbl">sources · 실제로 인용한 근거</span>', 24, 290, 832, 146);
    r.count = kel('counter', '', 560, 300, 280);
    r.src = kel('card', '<div class="cid">sdm-01-1</div><span class="tag sdm">서대문구</span><div class="ct">연희동 생활쓰레기</div>', 594, 58, 248, 56);
    r.note = kel('note', '통과 못 한 인용(sp-02-1)은 sources에 넣지 않습니다. 이후 처리(재생성·문장 제거·보류)는 팀이 정합니다.', 330, 340, 500, 60);
    return r;
  },
  show(i, r) {
    tog(r.c1, 'ok', i >= 1); tog(r.cards[0], 'ok', i >= 1); tog(r.l1, 'on', i >= 1);
    tog(r.c2, 'bad', i >= 2); tog(r.l2, 'on', i >= 2); tog(r.x, 'hide', i < 2); tog(r.xl, 'hide', i < 2);
    if (i >= 3) { at(r.src, 40, 340); r.src.style.opacity = 1; } else { at(r.src, 594, 58); r.src.style.opacity = 0; }
    tog(r.src, 'ok', i >= 3);
    r.count.innerHTML = `candidates <b>3</b> · sources <b>${i >= 3 ? 1 : 0}</b>`;
    tog(r.note, 'hide', i < 4);
  },
};

/* ---------------- Scene 4: failure classification ---------------- */
const CHECKS = ['정답 청크가 top5에?', 'top3 안에?', '답변 사실이 맞나?', '인용이 맞나?'];
const BINS = [['검색 실패', '→ 이명지 (수집 누락이면 이정은)'], ['순위 실패', '→ 이명지 (재정렬)'], ['생성 실패', '→ 강성수 (생성기)'], ['인용 실패', '→ 강성수 (인용 연결)']];
const CX = [150, 330, 510, 690];
const QS = ['Q-03', 'Q-07', 'Q-11', 'Q-15'];
const MOVES = (() => { const m = []; QS.forEach((q, k) => { for (let j = 0; j <= k; j++) m.push({ card: k, at: 'check', j, yes: j < k }); m.push({ card: k, at: 'bin', j: k }); }); return m; })();
const scene4 = {
  short: '평가: 원인 분류',
  keys: [
    '점수 하나로 합치면 틀렸다는 것만 알고 누가 고칠지는 모릅니다. 원인을 나눠야 담당자에게 돌려보낼 수 있습니다.',
    '순서가 중요합니다. 정답 청크가 후보에 없으면 생성기를 아무리 고쳐도 소용이 없습니다.',
    '순위 실패는 상위 5개에는 있지만 상위 3개에서 빠진 경우입니다. 생성기는 상위 3개만 받습니다.',
    '오답 카드 Q-03~Q-15는 가상 예시입니다.',
  ],
  captions() {
    const c = ['오답이 난 문항 4건이 대기 중입니다. 하나씩 질문 사다리를 내려갑니다.'];
    MOVES.forEach((m) => {
      const q = QS[m.card];
      if (m.at === 'check') c.push(`${q}: ${CHECKS[m.j]} → ${m.yes ? '예, 다음 질문으로' : '아니오. 원인이 여기서 정해집니다.'}`);
      else c.push(`${q} → ${BINS[m.j][0]}. 고칠 사람 ${BINS[m.j][1].replace('→ ', '')}`);
    });
    c.push('오답 4건이 원인별로 나뉘었습니다. 이제 무엇을 누가 고칠지 압니다.');
    return c;
  },
  build() {
    const r = { checks: [], bins: [], ans: [] };
    kel('mono', '오답 대기열', 20, 60);
    CHECKS.forEach((t, j) => {
      r.checks.push(kel('check', t, CX[j], 70, 160, 54));
      r.ans.push(kel('ans', '', CX[j] + 50, 34, 60));
      r.bins.push(kel('bin', `<div class="bt">${BINS[j][0]}</div><div class="bo">${BINS[j][1]}</div>`, CX[j], 296, 160, 136));
      if (j < 3) kel('arrow tiny', '예→', CX[j] + 160, 88, 20);
    });
    r.cards = QS.map((q) => kel('qcard', q, 20, 0, 90, 38));
    return r;
  },
  show(i, r) {
    const last = Array(QS.length).fill(null);
    for (let s = 0; s < Math.min(i, MOVES.length); s++) last[MOVES[s].card] = MOVES[s];
    r.cards.forEach((e, k) => {
      const m = last[k];
      if (!m) at(e, 20, 86 + k * 48);
      else if (m.at === 'check') at(e, CX[m.j] + 35, 160);
      else at(e, CX[m.j] + 35, 340);
    });
    const cur = i >= 1 && i <= MOVES.length ? MOVES[i - 1] : null;
    r.checks.forEach((c, j) => tog(c, 'cur', cur && cur.at === 'check' && cur.j === j));
    r.ans.forEach((a, j) => {
      const show = cur && cur.at === 'check' && cur.j === j;
      a.className = 'k ans' + (show ? (cur.yes ? ' yes' : ' no') : ' hide');
      a.textContent = show ? (cur.yes ? '예' : '아니오') : '';
    });
    r.bins.forEach((b, j) => tog(b, 'lit', last[j] && last[j].at === 'bin'));
  },
};

/* ---------------- Scene 5: Ragas ---------------- */
const FACTS = [
  { t: '연희동은 규칙 A를 따른다', llm: 1, hum: 1, span: 0 },
  { t: '배출은 저녁 시간대에 한다', llm: 0, hum: 0, span: -1 },
  { t: '규칙 A는 단독주택에만 적용된다', llm: 1, hum: 0, span: 0 },
];
const scene5 = {
  short: 'Ragas: 필수 사실 판정',
  keys: [
    'Ragas는 채점 단계에서 의미 판단만 맡습니다. 상태·인용 ID·Hit@5는 코드로 먼저 채점합니다.',
    '근거 없는 문항은 정답이 비어 있어 Ragas 대상이 아닙니다. status 규칙으로 판정합니다.',
    '한국어 조건부 사실("단독주택에만")에 판정기가 느슨할 수 있습니다. 그래서 dev셋에서 사람 채점과의 일치율을 먼저 잽니다.',
    '"전부 1이어야 충족" 같은 통과 기준은 결과를 보기 전에 내가 정해서 기록합니다. 판정 모델과 temperature는 고정합니다.',
  ],
  captions() { return [
    'Ragas에 statements(필수 사실, 원문 기반 정답표)와 context(생성된 답변)를 넣습니다. 답변 가능 문항만 여기 옵니다.',
    '사실 1 "연희동은 규칙 A를 따른다": 답변 첫 문장이 뒷받침합니다 → 1.',
    '사실 2 "배출은 저녁 시간대에 한다": 답변에서 뒷받침하는 구절을 찾지 못했습니다 → 0.',
    '사실 3 "단독주택에만 적용된다": 판정기는 첫 문장을 근거로 1을 줬습니다. 하지만 답변에는 "단독주택에만"이라는 조건이 없습니다.',
    '판정기 기준 2/3. 예시 기준(전부 1이어야 충족)으로는 이 문항은 필수 사실 미충족입니다.',
    '사람 채점을 나란히 놓으니 사실 3에서 어긋납니다. 일치율 2/3. 판정기를 믿기 전에 이 숫자부터 확인합니다.',
    '판정 모델과 temperature를 고정하고, 점수는 실행 기록의 run_id 아래 scores에 붙입니다.',
  ]; },
  build() {
    const r = { facts: [], llm: [], hum: [] };
    kel('panel', '<span class="lbl">statements = 필수 사실 (정답표 · 예시)</span>', 24, 24, 500, 236);
    r.hl = kel('colh', 'LLM 판정', 388, 50, 64); r.hh = kel('colh', '사람', 454, 50, 56);
    FACTS.forEach((f, n) => {
      r.facts.push(kel('fact', f.t, 40, 76 + n * 60, 336, 44));
      r.llm.push(kel('cell', '·', 396, 82 + n * 60, 48, 32));
      r.hum.push(kel('cell', '·', 458, 82 + n * 60, 48, 32));
    });
    kel('panel', '<span class="lbl">context = 생성된 답변 (예시)</span>', 556, 24, 300, 236);
    r.s0 = kel('span', '예시 자료에서 연희동에는 규칙 A가 적용됩니다.', 572, 70, 268);
    r.s1 = kel('span', '근거는 서대문구 안내 페이지입니다.', 572, 140, 268);
    r.lens = kel('lens', '', 820, 210);
    r.res = kel('result', '', 24, 280, 832, 46);
    r.agree = kel('result', '', 24, 338, 832, 46);
    r.pills = kel('', '<div style="display:flex;gap:8px;flex-wrap:wrap"><span class="pill">판정 모델 고정</span><span class="pill">temperature 고정</span><span class="pill">scores{} → run_id</span><span class="pill">보류 문항은 status 규칙</span></div>', 24, 404, 832);
    return r;
  },
  show(i, r) {
    r.facts.forEach((f, n) => tog(f, 'cur', i === n + 1));
    FACTS.forEach((f, n) => {
      const c = r.llm[n], seen = i >= n + 1;
      c.className = 'k cell' + (seen ? (f.llm ? ' one' : ' zero') : '');
      c.textContent = seen ? String(f.llm) : '·';
      const h = r.hum[n], hs = i >= 5;
      h.className = 'k cell' + (hs ? (f.hum ? ' one' : ' zero') : '') + (hs && f.hum !== f.llm && i === 5 ? ' flash' : '');
      h.textContent = hs ? String(f.hum) : '·';
    });
    tog(r.hh, 'dim', i < 5);
    const cur = i >= 1 && i <= 3 ? FACTS[i - 1] : null;
    tog(r.s0, 'hl', cur && cur.span === 0);
    tog(r.lens, 'hide', !cur);
    if (cur) { if (cur.span === 0) at(r.lens, 690, 58); else { at(r.lens, 760, 196); } r.lens.textContent = cur.span === 0 ? '' : '?'; }
    else at(r.lens, 820, 210);
    r.res.innerHTML = '판정기 결과: 1 + 0 + 1 = <b>2/3</b> → 예시 기준(전부 1)으로 <b>필수 사실 미충족</b>';
    tog(r.res, 'hide', i < 4);
    r.agree.innerHTML = 'LLM 판정 vs 사람 채점: 3개 중 2개 일치 → 일치율 <b>2/3</b> (사실 3: 조건을 놓친 느슨한 판정)';
    tog(r.agree, 'hide', i < 5);
    tog(r.pills, 'hide', i < 6);
  },
};

/* ---------------- Scene 6: Langfuse ---------------- */
const X0 = 200, TW = 640;
const scene6 = {
  short: 'Langfuse: Trace와 비용',
  keys: [
    '질문 하나가 Trace 하나입니다. 내가 정한 run_id와 question_id가 연결 고리라서, 실행 기록 스키마를 먼저 정해야 합니다.',
    'langchain CallbackHandler를 거치는 생성 호출은 토큰이 자동 기록됩니다. Ragas 판정처럼 콜백 밖 호출은 usage_details를 직접 넣어야 합니다(Langfuse는 토큰을 추정하지 않음).',
    '평가용 호출은 evaluator 태그로 생성 호출과 구분합니다.',
    '품질이 비슷한 구성끼리만 비용을 비교합니다. Langfuse SDK의 Python 3.15 지원 여부는 아직 확인 전입니다.',
  ],
  captions() { return [
    '질문 하나가 Trace 하나가 됩니다. 직접 정한 run_id와 question_id로 묶습니다.',
    '검색 단계가 하위 기록(observation)으로 남습니다: 후보, 점수, 순위.',
    '생성 호출은 CallbackHandler가 모델, 토큰, 지연을 자동으로 기록합니다.',
    'Ragas 판정 호출은 콜백을 거치지 않습니다. Langfuse는 토큰을 추정하지 않으므로 비용이 비어 있습니다.',
    'usage_details를 직접 넣어야 판정 비용도 보입니다. evaluator 태그로 생성 호출과 구분합니다.',
    'create_score(trace_id=...)로 사실·인용·상태 점수를 Trace에 붙입니다.',
    'A/B/C 구성별 품질과 토큰 비용을 같은 실행 ID 체계로 비교합니다. 품질이 비슷한 구성끼리만 비용을 봅니다.',
  ]; },
  build() {
    const r = {};
    const row = (y, t, s) => kel('rowlbl', `${t}<small>${s}</small>`, 24, y, 170);
    row(34, 'Trace', 'run_id r-001 · dev-03');
    row(86, '검색 span', '후보·점수·순위');
    row(132, '생성 호출', 'CallbackHandler');
    row(196, '판정 호출', 'evaluator 태그 · 평가 단계');
    r.trace = kel('wbar trace', '', X0, 36, TW);
    r.search = kel('wbar span1', '', X0, 88, TW * 0.22);
    r.gen = kel('wbar gen', '', X0 + TW * 0.22, 134, TW * 0.56);
    r.judge = kel('wbar judge', '', X0 + TW * 0.8, 198, TW * 0.2);
    r.sep = kel('', '', 0, 0);
    r.gtok = kel('tok', '입력 1,240 · 출력 180 토큰 (예시)', X0 + 230, 168);
    r.jtok = kel('tok miss', '토큰 ? (콜백 밖)', X0 + 330, 236);
    r.scLbl = kel('rowlbl', 'Score<small>create_score(trace_id)</small>', 24, 280, 170);
    r.sc = kel('', '<div style="display:flex;gap:8px;flex-wrap:wrap"><span class="sc">필수 사실 0</span><span class="sc">인용 1</span><span class="sc">상태 정답</span></div>', X0, 286, 520);
    r.cmpWrap = kel('', '', 24, 336, 832, 116);
    const groups = [['A · 벡터', .62, .5], ['B · 결합', .78, .56], ['C · +재정렬', .82, .82]];
    r.cmpWrap.innerHTML = '<div class="rowlbl" style="margin-bottom:6px">비교 화면 <small>막대 모양만 예시 · 실제 값 아님</small></div><div style="display:grid;grid-template-columns:repeat(3,1fr);gap:24px">' +
      groups.map((g) => `<div class="cmp"><div class="h">${g[0]}</div><div class="r q"><span>품질</span><i style="transform:scaleX(${g[1]})"></i></div><div class="r c"><span>비용</span><i style="transform:scaleX(${g[2]})"></i></div></div>`).join('') + '</div>';
    return r;
  },
  show(i, r) {
    tog(r.trace, 'on', i >= 0);
    tog(r.search, 'on', i >= 1);
    tog(r.gen, 'on', i >= 2); tog(r.gtok, 'hide', i < 2);
    tog(r.judge, 'on', i >= 3); tog(r.sep, 'hide', i < 3); tog(r.jtok, 'hide', i < 3);
    r.jtok.className = 'k tok ' + (i >= 4 ? 'fill' : 'miss') + (i < 3 ? ' hide' : '');
    r.jtok.textContent = i >= 4 ? 'usage_details: 입력 610 · 출력 40 (예시)' : '토큰 ? (콜백 밖 · 추정 안 함)';
    tog(r.scLbl, 'hide', i < 5); tog(r.sc, 'hide', i < 5);
    tog(r.cmpWrap, 'hide', i < 6);
  },
};


  return { SCENES: [scene1, scene2, scene3, scene4, scene5, scene6], W, H };
}
