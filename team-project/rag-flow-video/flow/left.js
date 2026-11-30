// Streamlit 패널: 질문하기 → 말풍선이 커져 흐름 장면으로 들어감 → 장면(실제 실행 기록 재생)이 끝나면
// "trace 기록" 칩이 오른쪽 경계 밖으로 나가며 Langfuse 패널에 신호를 넘긴다.
(() => {
  if (window.__flyInstalled) return "already";
  window.__flyInstalled = true;
  const SERVER = "http://localhost:8765";
  const ACCENT = "#b4532a";
  const GROW = 650, HOLD = 450, DROP = 650, EXIT = 750, FADE = 500;

  const style = document.createElement("style");
  style.textContent = `
    .fly-bubble{position:fixed;left:0;top:0;z-index:2147483647;pointer-events:none;padding:14px 22px;
      border-radius:14px;background:#1f1e1d;color:#faf9f5;border:2px solid ${ACCENT};
      font:600 22px/1.35 -apple-system,"Apple SD Gothic Neo",sans-serif;white-space:nowrap;
      transform-origin:left top}
    .fly-bubble small{display:block;margin-bottom:4px;color:#f0c9b8;letter-spacing:.02em;
      font:500 12px/1.4 ui-monospace,Menlo,monospace}
    .flow-overlay{position:fixed;inset:0;z-index:2147483600;border:0;width:100vw;height:100vh;
      background:#faf9f5;opacity:0;transition:opacity .4s}`;
  document.head.appendChild(style);

  const post = (event) =>
    fetch(`${SERVER}/`, { method: "POST", body: JSON.stringify(event) }).catch(() => {});

  const readForm = () => {
    const input = document.querySelector('input[aria-label="질문"]');
    // 지역 선택 상자는 값이 텍스트가 아니라 combobox input의 value에 들어 있다.
    const district = document.querySelector('input[role="combobox"][aria-label="지역"]')?.value.trim() || "";
    return { input, question: (input?.value || "").trim(), district };
  };

  const bubbleEl = (label, question) => {
    const bubble = document.createElement("div");
    bubble.className = "fly-bubble";
    const small = document.createElement("small");
    small.textContent = label;
    bubble.append(small, document.createTextNode(question));
    document.body.appendChild(bubble);
    return bubble;
  };

  // 장면 SVG(viewBox 960x1000, xMidYMid meet) 좌표를 화면 좌표로 바꾼다.
  const sceneToScreen = (x, y) => {
    const s = Math.min(innerWidth / 960, innerHeight / 1000);
    return { x: (innerWidth - 960 * s) / 2 + x * s, y: (innerHeight - 1000 * s) / 2 + y * s, s };
  };

  let current = null; // 진행 중인 질문 하나

  const start = ({ input, question, district }) => {
    const askedAt = Date.now();
    const from = input.getBoundingClientRect();
    const bubble = bubbleEl(`질문 · ${district}`, question);
    const scale = 1.5;
    const width = bubble.offsetWidth * scale;
    const cx = innerWidth / 2 - width / 2, cy = innerHeight * 0.42;
    const chip = sceneToScreen(116, 118); // 장면의 원질문 칸
    const total = GROW + HOLD + DROP;
    bubble.animate(
      [
        { transform: `translate(${from.left}px,${from.top}px) scale(1)`, opacity: 1, easing: "cubic-bezier(.2,.8,.2,1)" },
        { transform: `translate(${cx}px,${cy}px) scale(${scale})`, opacity: 1, offset: GROW / total },
        { transform: `translate(${cx}px,${cy}px) scale(${scale})`, opacity: 1, offset: (GROW + HOLD) / total, easing: "cubic-bezier(.55,0,.45,1)" },
        { transform: `translate(${chip.x}px,${chip.y}px) scale(${0.62 * chip.s})`, opacity: 0 },
      ],
      { duration: total, fill: "forwards" },
    ).finished.then(() => bubble.remove());

    // 흐름 장면: 해당 질문의 실행 기록이 저장되면 그 기록으로 재생된다.
    const overlay = document.createElement("iframe");
    overlay.className = "flow-overlay";
    const q = new URLSearchParams({ question, district, after: String(askedAt) });
    overlay.src = `${SERVER}/flow.html?${q}`;
    document.body.appendChild(overlay);
    setTimeout(() => { overlay.style.opacity = 1; }, GROW + HOLD - 150);

    current = { askedAt, question, district, overlay };
    post({ type: "ask", question, district, t: askedAt });
    return current;
  };

  const handoff = ({ status, chip }) => {
    if (!current) return;
    const { question, district, overlay, askedAt } = current;
    // 장면 안 칩 위치(iframe 내부 좌표 = 화면 좌표, iframe이 화면 전체를 덮음)에서 출발
    const bubble = bubbleEl(`trace 기록 · ${status}`, question);
    const startX = chip.x, startY = chip.y - 8;
    const exitX = innerWidth + 24;
    bubble.animate(
      [
        { transform: `translate(${startX}px,${startY}px) scale(1)`, easing: "cubic-bezier(.55,0,1,.45)" },
        { transform: `translate(${exitX}px,${startY}px) scale(1)` },
      ],
      { duration: EXIT, fill: "forwards" },
    ).finished.then(() => {
      bubble.remove();
      overlay.style.opacity = 0;
      setTimeout(() => overlay.remove(), FADE);
    });
    const now = Date.now();
    post({
      type: "handoff", status, question, district, t: askedAt,
      label: `trace 기록 · ${status}`, scale: 1,
      exitAt: now, exitDuration: EXIT,
      // 오른쪽 패널이 같은 궤적을 화면 픽셀로 이어 그리는 데 쓰는 좌표(CSS px)와 배율
      dpr: devicePixelRatio, leftWidth: innerWidth,
      stageLeft: startX, stageTop: startY, exitLeft: exitX,
    });
    current = null;
  };

  window.addEventListener("message", (e) => {
    if (e.data?.type === "sceneDone" && current && e.source === current.overlay.contentWindow) handoff(e.data);
  });

  document.addEventListener("click", (e) => {
    const button = e.target.closest?.("button");
    if (!button || button.innerText.trim() !== "질문하기") return;
    const form = readForm();
    if (!form.question || current) return;
    start(form);
  }, true);

  return "installed";
})();
