// Langfuse 패널: 질문 신호로 HUD를 켜고, 흐름 장면이 끝나 넘어온 "trace 기록" 칩을 이어받아
// 실제 trace 행이 표에 도착하면 그 행으로 내려앉힌다. 신호는 ego 감시 스크립트가 __lfDispatch로 넣는다.
(() => {
  if (window.__lfInstalled) return "already";
  window.__lfInstalled = true;
  const ACCENT = "#b4532a";
  const PHASES = ["질문", "검색·생성", "Langfuse 전송", "기록됨"];
  const REFRESH_MS = 3000;
  const GIVE_UP_MS = 60000; // 칩이 넘어온 뒤 기준

  const style = document.createElement("style");
  style.textContent = `
    .lf-bubble{position:fixed;left:0;top:0;z-index:2147483647;pointer-events:none;padding:14px 22px;
      border-radius:14px;background:#1f1e1d;color:#faf9f5;border:2px solid ${ACCENT};
      font:600 22px/1.35 -apple-system,"Apple SD Gothic Neo",sans-serif;white-space:nowrap;
      transform-origin:left top}
    .lf-bubble small{display:block;margin-bottom:4px;color:#f0c9b8;letter-spacing:.02em;
      font:500 12px/1.4 ui-monospace,Menlo,monospace}
    .lf-hud{position:fixed;right:16px;bottom:16px;z-index:2147483646;width:360px;pointer-events:none;
      background:#faf9f5;color:#1f1e1d;border:1px solid #e5e2d8;border-radius:12px;padding:14px 16px;
      opacity:0;transition:opacity .4s}
    .lf-hud .eyebrow{font:600 11px/1.4 ui-monospace,Menlo,monospace;letter-spacing:.06em;color:#8a8574}
    .lf-hud .row{display:flex;align-items:baseline;justify-content:space-between;margin-top:2px}
    .lf-hud .title{font:600 16px/1.3 -apple-system,"Apple SD Gothic Neo",sans-serif}
    .lf-hud .counter{font:600 30px/1 Georgia,"Source Serif 4",serif;font-variant-numeric:tabular-nums}
    .lf-hud .bar{display:flex;gap:4px;margin:10px 0 6px}
    .lf-hud .bar span{flex:1;height:4px;border-radius:2px;background:#e5e2d8;transition:background .3s}
    .lf-hud .labels{display:flex;gap:4px;font:500 10px/1.3 ui-monospace,Menlo,monospace;color:#8a8574}
    .lf-hud .labels span{flex:1}
    .lf-hud .log{margin-top:8px;font:12px/1.45 ui-monospace,Menlo,monospace;color:#3d3929;
      white-space:nowrap;overflow:hidden;text-overflow:ellipsis}`;
  document.head.appendChild(style);

  const hud = document.createElement("div");
  hud.className = "lf-hud";
  hud.innerHTML = `<div class="eyebrow"></div>
    <div class="row"><div class="title"></div><div class="counter">0.0s</div></div>
    <div class="bar">${PHASES.map(() => "<span></span>").join("")}</div>
    <div class="labels">${PHASES.map((p) => `<span>${p}</span>`).join("")}</div>
    <div class="log"></div>`;
  document.body.appendChild(hud);
  const $ = (sel) => hud.querySelector(sel);

  let run = null; // 진행 중인 질문 하나의 상태

  const setPhase = (index, log) => {
    $(".eyebrow").textContent = `STEP ${index + 1}/${PHASES.length}`;
    $(".title").textContent = PHASES[index];
    [...hud.querySelectorAll(".bar span")].forEach((seg, i) => {
      seg.style.background = i < index ? "#3d3929" : i === index ? ACCENT : "#e5e2d8";
    });
    if (log) $(".log").textContent = log;
    hud.style.opacity = 1;
  };

  const tickCounter = () => {
    if (!run) return;
    const end = run.landedAt ?? Date.now();
    $(".counter").textContent = `${((end - run.t) / 1000).toFixed(1)}s`;
    if (!run.landedAt) requestAnimationFrame(tickCounter);
  };

  const table = () => {
    const headers = [...document.querySelectorAll("thead th")].map((th) => th.innerText.trim());
    const col = (name) => headers.findIndex((h) => h.startsWith(name));
    // 표는 보이는 행만 렌더링하므로 "이전에 본 행" 집합 대신 시작 시각(브라우저 현지 시간)으로 새 행을 고른다.
    const toMs = (text) => {
      const [d, t] = text.split(" ");
      const [y, mo, day] = d.split("-").map(Number);
      const [h, mi, s] = t.split(":").map(Number);
      return new Date(y, mo - 1, day, h, mi, s).getTime();
    };
    return [...document.querySelectorAll("tbody tr")]
      .map((tr) => ({ tr, cells: [...tr.querySelectorAll("td")].map((td) => td.innerText.trim()) }))
      .filter(({ cells }) => /^\d{4}-\d{2}-\d{2}/.test(cells[col("Start Time")] || ""))
      .map(({ tr, cells }) => ({
        tr,
        startMs: toMs(cells[col("Start Time")]),
        name: cells[col("Name")],
        latency: cells[col("Latency")] || "",
        cost: cells[col("Cost")] || "",
      }));
  };

  const enter = (ev) => {
    // 왼쪽 패널의 마지막 이동 구간을 화면 픽셀로 옮겨 같은 시각·같은 곡선으로 이어서 재생한다.
    const k = ev.dpr / devicePixelRatio;
    const scale = (ev.scale ?? 1) * k;
    const shift = ev.leftWidth * ev.dpr; // 왼쪽 패널 폭(화면 픽셀)만큼 좌표를 당긴다.
    const xFrom = (ev.stageLeft * ev.dpr - shift) / devicePixelRatio;
    const xTo = (ev.exitLeft * ev.dpr - shift) / devicePixelRatio;
    const y = (ev.stageTop * ev.dpr) / devicePixelRatio;
    const bubble = document.createElement("div");
    bubble.className = "lf-bubble";
    const small = document.createElement("small");
    small.textContent = ev.label;
    bubble.append(small, document.createTextNode(ev.question));
    document.body.appendChild(bubble);
    bubble.style.transform = `translate(-9999px,0) scale(${scale})`;
    const head = document.querySelector("thead")?.getBoundingClientRect();
    const parkY = Math.max(140, (head?.top ?? 320) - bubble.offsetHeight - 14);
    const parkX = (head?.left ?? 32) + 12; // 필터 패널을 가리지 않게 표 왼쪽 위에서 대기
    bubble.animate(
      [
        { transform: `translate(${xFrom}px,${y}px) scale(${scale})`, easing: "cubic-bezier(.55,0,1,.45)" },
        { transform: `translate(${xTo}px,${y}px) scale(${scale})` },
      ],
      { duration: ev.exitDuration, delay: ev.exitAt - Date.now(), fill: "forwards" },
    ).finished.then(() =>
      bubble.animate(
        [
          { transform: `translate(${xTo}px,${y}px) scale(${scale})` },
          { transform: `translate(${parkX}px,${parkY}px) scale(1)` },
        ],
        { duration: 800, easing: "cubic-bezier(0,.55,.45,1)", fill: "forwards" },
      ).finished,
    ).then(() => {
      if (!run || run.bubble !== bubble || run.landedAt) return;
      run.pulse = bubble.animate(
        [{ borderColor: ACCENT }, { borderColor: "#f0c9b8" }, { borderColor: ACCENT }],
        { duration: 1200, iterations: Infinity },
      );
    });
    return bubble;
  };

  const land = (newRows) => {
    const target = newRows.find((r) => r.name === "rag-pipeline") || newRows[0];
    const rect = target.tr.getBoundingClientRect();
    const { bubble } = run;
    run.pulse?.cancel();
    const scale = Math.max(0.35, rect.height / bubble.offsetHeight);
    const from = getComputedStyle(bubble).transform;
    bubble.animate(
      [
        { transform: from, opacity: 1 },
        { transform: `translate(${rect.left + 8}px,${rect.top}px) scale(${scale})`, opacity: 1, offset: 0.8 },
        { transform: `translate(${rect.left + 8}px,${rect.top}px) scale(${scale})`, opacity: 0 },
      ],
      { duration: 900, easing: "cubic-bezier(.4,0,.2,1)", fill: "forwards" },
    ).finished.then(() => {
      bubble.remove();
      for (const row of newRows) {
        row.tr.animate(
          [{ backgroundColor: "rgba(180,83,42,.26)" }, { backgroundColor: "rgba(180,83,42,0)" }],
          { duration: 4000, easing: "ease-out" },
        );
      }
    });
    run.landedAt = Date.now();
    const parts = newRows.map((r) => `${r.name} ${r.latency}${r.cost && r.cost !== "—" ? ` ${r.cost}` : ""}`);
    setPhase(3, `기록됨 · ${run.status} · ${parts.join(" · ")}`);
  };

  const refreshLoop = () => {
    if (!run || run.landedAt) return;
    if (Date.now() - run.handoffAt > GIVE_UP_MS) {
      setPhase(2, "Langfuse 표에 도착하지 않음 — 서버 수집 지연 또는 전송 실패");
      return;
    }
    document.querySelector('button[title="Refresh"]')?.click();
    setTimeout(() => {
      if (!run || run.landedAt) return;
      const fresh = table().filter((r) => r.startMs >= run.matchAfter - 1500); // 표시 시각은 초 단위라 1.5초 여유
      if (fresh.some((r) => r.name === "rag-pipeline")) land(fresh);
      else setTimeout(refreshLoop, REFRESH_MS);
    }, 700);
  };

  const onAsk = (ev) => {
    if (run && !run.landedAt) run.bubble?.remove();
    run = { t: ev.t, matchAfter: ev.matchAfter ?? ev.t, bubble: null, landedAt: null, handoffAt: null, pulse: null, status: null };
    setPhase(1, `run() · trace_pipeline("RAG A") — ${ev.question}`);
    requestAnimationFrame(tickCounter);
  };

  // span은 파이프라인이 끝난 뒤 전송되므로, 장면이 끝나 칩이 넘어온 뒤부터만 표를 새로고침한다(팀 서버 부하 감소).
  const onHandoff = (ev) => {
    if (!run) onAsk(ev);
    if (ev.matchAfter) run.matchAfter = ev.matchAfter;
    run.status = ev.status;
    run.handoffAt = Date.now();
    run.bubble = enter(ev);
    setPhase(2, `${ev.status} · OTel span 전송 → Langfuse 수집 대기`);
    setTimeout(refreshLoop, REFRESH_MS);
  };

  window.__lfDispatch = (ev) => {
    if (ev.type === "ask") onAsk(ev);
    else if (ev.type === "handoff") onHandoff(ev);
    return window.__lfState();
  };
  window.__lfState = () =>
    run ? { phase: $(".title").textContent, log: $(".log").textContent, counter: $(".counter").textContent, landed: !!run.landedAt } : null;
  return "installed";
})();
