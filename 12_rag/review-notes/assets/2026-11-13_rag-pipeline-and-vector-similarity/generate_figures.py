"""Study figures for review-notes/2026-11-13_rag-pipeline-and-vector-similarity.md.

Two steps, so that behavior data comes from the lesson's own environment:

1. data  - run in the project env (Level 1); executes the real text splitter and
           writes 2026-11-13_chunk-spans.json next to this script.
     cd <12_rag/chapter01> && uv run --no-sync python <this file> data
2. plot  - run anywhere matplotlib is available; reads only the JSON + stdlib/numpy.
     uv run --no-project --with matplotlib python <this file> plot [out_dir]
"""
import json
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
PREFIX = "2026-11-13_"
DATA = HERE / f"{PREFIX}chunk-spans.json"
MODE = sys.argv[1] if len(sys.argv) > 1 else "plot"

RAW = """[스파르타대학교 수강신청 및 성적 장학 규정]
제1조(신청 학점): 학생은 학기당 최소 12학점에서 최대 19학점까지 수강 신청할 수 있습니다.
제2조(초과 신청): 직전 학기 평점 평균이 4.0 이상인 학생은 다음 학기에 최대 21학점까지 신청 가능합니다.
제3조(성적 장학금): 직전 학기 15학점 이상을 이수하고 평점 평균 3.5 이상을 취득한 학생 중 선발합니다.
단, F 학점이 포함된 과목이 있는 경우 성적 장학금 지급 대상에서 제외됩니다."""
SHORT = "\n".join(f"규정 {i}: 짧은 줄 예시 문장입니다 {i}" for i in range(1, 7))
MIXED = "\n".join(c * n for c, n in zip("가나다라마", (45, 30, 70, 30, 70)))

if MODE == "data":
    from importlib.metadata import version
    from langchain_text_splitters import CharacterTextSplitter, RecursiveCharacterTextSplitter

    def spans(splitter, text):
        return [[d.metadata["start_index"], d.metadata["start_index"] + len(d.page_content)]
                for d in splitter.create_documents([text])]

    def panel(cls, text, cs, co, **extra):
        sp = cls(chunk_size=cs, chunk_overlap=co, add_start_index=True, **extra)
        return {"text": text, "chunk_size": cs, "chunk_overlap": co, "spans": spans(sp, text)}

    R_, C_ = RecursiveCharacterTextSplitter, CharacterTextSplitter
    out = {
        "langchain-text-splitters": version("langchain-text-splitters"),
        "panels": {
            "recursive_class": panel(R_, RAW, 90, 40),
            "recursive_cs60": panel(R_, RAW, 60, 40),
            "recursive_short": panel(R_, SHORT, 90, 40),
            "recursive_mixed": panel(R_, MIXED, 90, 40),
            "character_class": panel(C_, RAW, 90, 40, separator=""),
        },
    }
    DATA.write_text(json.dumps(out, ensure_ascii=False, indent=1), encoding="utf-8")
    print("wrote", DATA)
    sys.exit(0)

import matplotlib  # noqa: E402
matplotlib.use("Agg")
import matplotlib.pyplot as plt  # noqa: E402
from matplotlib import font_manager  # noqa: E402
from matplotlib.patches import FancyBboxPatch, FancyArrowPatch, Arc  # noqa: E402
import numpy as np  # noqa: E402

OUT = Path(sys.argv[2]) if len(sys.argv) > 2 else HERE

# --- theme (dataviz reference palette, light) ---
SURFACE = "#fcfcfb"
INK = "#0b0b0b"
INK2 = "#52514e"
MUTED = "#a3a29c"
GRID = "#e6e5e0"
BLUE, ORANGE, AQUA = "#2a78d6", "#eb6834", "#1baf7a"
BLUE_T, ORANGE_T, AQUA_T = "#e3eefb", "#fde8df", "#dcf3ea"

KOREAN_FONTS = [  # first one that exists wins
    ("/System/Library/Fonts/AppleSDGothicNeo.ttc", "Apple SD Gothic Neo"),       # macOS
    ("C:/Windows/Fonts/malgun.ttf", "Malgun Gothic"),                             # Windows
    ("/usr/share/fonts/truetype/nanum/NanumGothic.ttf", "NanumGothic"),           # Linux
    ("/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc", "Noto Sans CJK JP"),
]
for _path, _family in KOREAN_FONTS:
    if Path(_path).exists():
        font_manager.fontManager.addfont(_path)
        FONT_FAMILY = _family
        break
else:
    sys.exit("No Korean font found; install one (e.g. NanumGothic) or skip the figures.")
plt.rcParams.update({
    "font.family": FONT_FAMILY,
    "axes.unicode_minus": False,
    "figure.facecolor": SURFACE,
    "axes.facecolor": SURFACE,
    "savefig.facecolor": SURFACE,
    "text.color": INK,
    "axes.edgecolor": MUTED,
    "axes.labelcolor": INK2,
    "xtick.color": INK2,
    "ytick.color": INK2,
    "font.size": 11,
})


def save(fig, name):
    path = OUT / f"{PREFIX}{name}.png"
    fig.savefig(path, dpi=200, bbox_inches="tight", pad_inches=0.25)
    plt.close(fig)
    print("wrote", path)


def box(ax, x, y, w, h, text, fill, edge, size=11, weight="normal", color=INK):
    ax.add_patch(FancyBboxPatch((x, y), w, h, boxstyle="round,pad=0.02,rounding_size=0.12",
                                fc=fill, ec=edge, lw=1.5))
    ax.text(x + w / 2, y + h / 2, text, ha="center", va="center", fontsize=size,
            weight=weight, color=color, linespacing=1.4)


def arrow(ax, x1, y1, x2, y2, color=INK2, style="-|>", ls="-"):
    ax.add_patch(FancyArrowPatch((x1, y1), (x2, y2), arrowstyle=style, mutation_scale=14,
                                 color=color, lw=1.6, linestyle=ls, shrinkA=0, shrinkB=0))


def canvas(w, h, xlim, ylim):
    fig, ax = plt.subplots(figsize=(w, h))
    ax.set_xlim(*xlim)
    ax.set_ylim(*ylim)
    ax.axis("off")
    return fig, ax


# ---------------------------------------------------------------- A. LLM vs RAG
def fig_llm_vs_rag():
    fig, ax = canvas(11, 5.0, (0, 11), (0, 5.2))
    q = "2026년 스파르타대 1학기\n축제 날짜·초청 가수는?"

    ax.text(0.2, 4.9, "① 단순 LLM 호출 — 암기 시험", fontsize=13, weight="bold")
    box(ax, 0.2, 3.3, 2.6, 1.1, q, "#f3f2ee", MUTED, size=10)
    box(ax, 3.6, 3.3, 2.2, 1.1, "LLM\n(학습 데이터만 앎)", BLUE_T, BLUE)
    box(ax, 6.6, 3.3, 4.2, 1.1, "\"정보가 없습니다\" 또는\n그럴듯한 날짜·가수를 지어냄", ORANGE_T, ORANGE)
    arrow(ax, 2.8, 3.85, 3.6, 3.85)
    arrow(ax, 5.8, 3.85, 6.6, 3.85)
    ax.text(8.7, 3.05, "지식 컷오프 · 환각", ha="center", fontsize=10, color=INK2)

    ax.text(0.2, 2.45, "② RAG — 오픈북 시험", fontsize=13, weight="bold")
    box(ax, 0.2, 0.75, 2.6, 1.1, q, "#f3f2ee", MUTED, size=10)
    box(ax, 3.6, 0.75, 2.2, 1.1, "검색 (Retrieval)\n축제 공지문", AQUA_T, AQUA)
    box(ax, 6.6, 0.75, 1.6, 1.1, "LLM\n+ {context}", BLUE_T, BLUE)
    box(ax, 8.9, 0.75, 1.9, 1.1, "5/14(목)~15(금)\n뉴진스·악동뮤지션", AQUA_T, AQUA, size=10)
    arrow(ax, 2.8, 1.3, 3.6, 1.3)
    arrow(ax, 5.8, 1.3, 6.6, 1.3)
    arrow(ax, 8.2, 1.3, 8.9, 1.3)
    ax.text(6.2, 0.4, "증강 (Augmented)", ha="center", fontsize=10, color=INK2)
    ax.text(9.85, 0.4, "문서 근거로 생성 (Generation)", ha="center", fontsize=10, color=INK2)
    save(fig, "llm-vs-rag")


# ------------------------------------------------------------ B. 5-stage pipeline
def fig_pipeline():
    fig, ax = canvas(12, 5.6, (0, 12), (0, 5.8))

    # indexing lane
    ax.add_patch(FancyBboxPatch((0.1, 2.95), 11.8, 2.65, boxstyle="round,pad=0.02,rounding_size=0.15",
                                fc="#f6f5f1", ec=GRID, lw=1))
    ax.text(0.35, 5.25, "인덱싱 (Indexing) — 질문이 오기 전, 배치 작업 = ETL", fontsize=12.5, weight="bold")
    stages = [
        ("① 수집\nLoading", "PDF·웹·DB → 텍스트", "Extract", "raw_text"),
        ("② 분할\nChunking", "긴 문서 → 청크", "Transform", "RecursiveCharacterTextSplitter"),
        ("③ 임베딩·저장", "청크 → 벡터 → 벡터 DB", "Transform → Load", "OpenAIEmbeddings\n+ InMemoryVectorStore"),
    ]
    xs = [0.4, 4.3, 8.2]
    for x, (title, what, etl, code) in zip(xs, stages):
        box(ax, x, 3.85, 3.3, 1.05, title, BLUE_T, BLUE, size=11.5, weight="bold")
        ax.text(x + 1.65, 3.62, what, ha="center", fontsize=10, color=INK)
        ax.text(x + 1.65, 3.38, f"{etl}  ·  {code}", ha="center", va="top", fontsize=8.5, color=INK2,
                linespacing=1.3)
    arrow(ax, 3.7, 4.37, 4.3, 4.37)
    arrow(ax, 7.6, 4.37, 8.2, 4.37)

    # vector store
    box(ax, 9.0, 2.1, 2.5, 0.7, "벡터 저장소", "#ffffff", MUTED, size=10.5)
    arrow(ax, 11.3, 3.85, 11.3, 2.8)

    # query lane
    ax.add_patch(FancyBboxPatch((0.1, 0.1), 11.8, 1.85, boxstyle="round,pad=0.02,rounding_size=0.15",
                                fc="#f6f5f1", ec=GRID, lw=1))
    ax.text(0.35, 1.62, "질의 (Query) — 질문이 들어온 즉시, 실시간", fontsize=12.5, weight="bold")
    box(ax, 0.4, 0.35, 2.0, 0.95, "사용자 질문", "#ffffff", MUTED, size=10.5)
    box(ax, 3.3, 0.35, 3.4, 0.95, "④ 검색 Retrieval\nas_retriever(k=1)", AQUA_T, AQUA, size=10.5)
    box(ax, 7.6, 0.35, 4.0, 0.95, "⑤ 생성 Generation\nprompt | model | StrOutputParser()", ORANGE_T, ORANGE, size=10.5)
    arrow(ax, 2.4, 0.82, 3.3, 0.82)
    arrow(ax, 6.7, 0.82, 7.6, 0.82)
    ax.text(7.15, 1.05, "{context}", ha="center", fontsize=9, color=INK2)
    # retrieval reads the store
    arrow(ax, 9.0, 2.45, 5.0, 1.3, color=AQUA, ls="--")
    ax.text(6.3, 2.12, "질문과 가장 유사한\n청크를 찾음 (코사인)", ha="center", fontsize=9, color=INK2)
    save(fig, "pipeline")


# ------------------------------------------------------- C. cosine vs euclidean
MANUAL_LABELS = {"각도가 작다 → 비슷": {"A": (0.15, -0.55), "B": (-0.55, 0.2)}}


def fmt(v):
    return "(" + ", ".join(f"{x:g}" for x in v) + ")"


def fig_cos_vs_euc():
    cases = [
        ("각도가 작다 → 비슷", np.array([4.0, 1.0]), np.array([3.0, 2.5])),
        ("같은 방향, 다른 길이", np.array([1.2, 1.2]), np.array([3.6, 3.6])),
        ("정반대 방향", np.array([3.0, 1.0]), np.array([-3.0, -1.0])),
    ]
    fig, axes = plt.subplots(1, 3, figsize=(12, 4.6))
    for ax, (title, a, b) in zip(axes, cases):
        cos = float(a @ b / (np.linalg.norm(a) * np.linalg.norm(b)))
        d = float(np.linalg.norm(a - b))
        lim = 4.6
        ax.set_xlim(-lim, lim)
        ax.set_ylim(-lim * 0.75, lim)
        ax.set_aspect("equal")
        ax.axhline(0, color=GRID, lw=1, zorder=0)
        ax.axvline(0, color=GRID, lw=1, zorder=0)
        ax.set_xticks([]); ax.set_yticks([])
        for s in ax.spines.values():
            s.set_visible(False)
        # euclidean distance segment
        # euclidean distance: drawn on top and shifted sideways so collinear cases stay visible
        dv = b - a
        nrm = np.array([-dv[1], dv[0]]) / np.linalg.norm(dv)
        if cos > 0:
            nrm = -nrm if nrm[0] < 0 else nrm
        sh = 0.35 * nrm
        ax.plot([a[0] + sh[0], b[0] + sh[0]], [a[1] + sh[1], b[1] + sh[1]],
                color=ORANGE, lw=2.4, ls="--", zorder=6)
        for v in (a, b):
            ax.plot([v[0], v[0] + sh[0]], [v[1], v[1] + sh[1]], color=ORANGE, lw=1.2, zorder=6)
        for v, c, name, lw, z in ((b, AQUA, "B", 2.2, 3), (a, BLUE, "A", 3.2, 4)):
            ax.add_patch(FancyArrowPatch((0, 0), tuple(v), arrowstyle="-|>", mutation_scale=16,
                                         color=c, lw=lw, zorder=z))
            # label on the side opposite the distance line
            off = v / np.linalg.norm(v) * 0.6 - sh * 0.8
            lx, ly = v[0] + off[0], v[1] + off[1]
            if title in MANUAL_LABELS:  # acute case: fixed offsets clear both arrow and dashed line
                dx, dy = MANUAL_LABELS[title][name]
                lx, ly = v[0] + dx, v[1] + dy
            ax.text(lx, ly, name, fontsize=12, weight="bold", color=INK, ha="center")
        # angle arc
        t1, t2 = sorted([np.degrees(np.arctan2(a[1], a[0])), np.degrees(np.arctan2(b[1], b[0]))])
        if t2 - t1 > 0.5:
            ax.add_patch(Arc((0, 0), 1.6, 1.6, theta1=t1, theta2=t2, color=INK2, lw=1.3))
        ax.set_title(title, fontsize=12.5, weight="bold", pad=8)
        ax.text(0, -lim * 0.75 + 0.35,
                f"A={fmt(a)}, B={fmt(b)}\n코사인 유사도 = {cos:.2f}   |   유클리드 거리 = {d:.2f}",
                ha="center", fontsize=10.5, color=INK,
                bbox=dict(boxstyle="round,pad=0.35", fc="#ffffff", ec=GRID))
    fig.suptitle("코사인은 '방향(각도)', 유클리드 거리는 '끝점 사이 직선 거리(주황 점선)'를 본다 (예시 벡터로 직접 계산)",
                 fontsize=12, color=INK2, y=0.02)
    fig.tight_layout(rect=(0, 0.05, 1, 1))
    save(fig, "cosine-vs-euclidean")


# ---------------------------------------------------- D. embedding similarity
def fig_embedding_bars():
    pairs = ["puppy ↔ dog", "puppy ↔ Apple"]
    vals = [0.559, 0.221]
    fig, ax = plt.subplots(figsize=(9, 2.9))
    y = np.arange(len(pairs))[::-1]
    ax.barh(y, vals, height=0.42, color=BLUE, zorder=3)
    for yi, v in zip(y, vals):
        ax.text(v + 0.015, yi, f"{v:.3f}", va="center", fontsize=11.5, weight="bold", color=INK)
    ax.set_yticks(y, pairs, fontsize=11.5)
    ax.set_xlim(0, 1)
    ax.set_xticks([0, 0.25, 0.5, 0.75, 1.0])
    ax.grid(axis="x", color=GRID, lw=1, zorder=0)
    for s in ("top", "right", "left"):
        ax.spines[s].set_visible(False)
    ax.tick_params(axis="y", length=0)
    ax.axvline(0.5, color=INK2, lw=1.2, ls=":", zorder=4)
    ax.text(0.505, 1.42, "0.5 이상이면 꽤 비슷 (강사 경험치)", fontsize=9.5, color=INK2, va="bottom")
    ax.set_ylim(-0.6, 1.75)
    ax.set_xlabel("코사인 유사도 (text-embedding-3-small, 1536차원 · 노트북 기록값)", fontsize=10)
    ax.set_title("뜻이 가까운 단어끼리 유사도가 높다", fontsize=12.5, weight="bold", loc="left")
    save(fig, "embedding-similarity")


# --------------------------------------------------------------- E. chunk overlap
def fig_chunk_overlap():
    data = json.loads(DATA.read_text(encoding="utf-8"))
    P = data["panels"]
    panels = [
        ("Recursive · 수업 예시 (줄 길이 25/54/63/62/44자)", P["recursive_class"],
         "끝 줄이 모두 40자를 넘고, 남겨도 다음 줄과 합치면 90자 초과 → 겹침 없음 (overlap을 20~89로 바꿔도 같음)"),
        ("Recursive · 같은 문서, chunk_size만 60으로 줄임", P["recursive_cs60"],
         "60자를 넘는 줄이 단어 단위로 다시 쪼개져 짧은 조각이 생김 → 그 조각들이 겹침"),
        ("Recursive · 짧은 줄 6개 (줄 길이 21자씩)", P["recursive_short"],
         "끝 줄 21자 ≤ 40자, 다음 줄을 붙여도 90자 이내 → 그 줄이 다음 청크에 다시 들어감"),
        ("Recursive · 줄 길이 45/30/70/30/70자", P["recursive_mixed"],
         "끝 줄 30자 ≤ 40자지만, 다음 줄(70자)을 붙이면 90자 초과 → 겹침 없음"),
        ('Character(separator="") · 수업 예시', P["character_class"],
         "글자 수로만 자름 → 90자마다 자르고(마지막 제외), 직전 약 40자를 겹침"),
    ]
    fig, axes = plt.subplots(len(panels), 1, figsize=(12, 12.6),
                             gridspec_kw=dict(height_ratios=[len(p[1]["spans"]) + 1.6 for p in panels]))
    for ax, (title, panel, note) in zip(axes, panels):
        text, sp = panel["text"], panel["spans"]
        n = len(sp)
        for i, ch in enumerate(text):
            if ch == "\n":
                ax.axvline(i, color=GRID, lw=1, zorder=0)
        for k, (s, e) in enumerate(sp):
            y = n - 1 - k
            ax.barh(y, e - s, left=s, height=0.62, color=BLUE, zorder=3)
            if k > 0:
                ps, pe = sp[k - 1]
                os_, oe = max(s, ps), min(e, pe)
                if oe > os_:
                    ax.barh(y, oe - os_, left=os_, height=0.62, color=ORANGE, zorder=4)
                    ax.text((os_ + oe) / 2, y, f"겹침 {oe - os_}자", ha="center", va="center",
                            fontsize=8.5, color="#ffffff", weight="bold", zorder=5)
            ax.text(e + 3, y, f"청크 {k + 1} · {e - s}자", va="center", fontsize=9, color=INK2)
        ax.set_xlim(0, len(text) + 45)
        ax.set_ylim(-0.7, n - 0.3)
        ax.set_yticks([])
        for s_ in ("top", "right", "left"):
            ax.spines[s_].set_visible(False)
        ax.tick_params(axis="x", labelsize=8.5)
        ax.set_title(f"{title}  [chunk_size={panel['chunk_size']}, overlap={panel['chunk_overlap']}]",
                     loc="left", fontsize=11.5, weight="bold")
        ax.text(1.0, 1.02, note, transform=ax.transAxes, ha="right", va="bottom", fontsize=9.5, color=INK2)
    axes[-1].set_xlabel(
        "원문에서의 글자 위치 (세로 회색 선 = 줄바꿈)   "
        f"langchain-text-splitters {data['langchain-text-splitters']} 실행 결과", fontsize=10)
    handles = [plt.Rectangle((0, 0), 1, 1, color=BLUE), plt.Rectangle((0, 0), 1, 1, color=ORANGE)]
    fig.legend(handles, ["청크", "앞 청크와 겹친 부분"], loc="upper right", ncol=2, frameon=False,
               bbox_to_anchor=(1.0, 0.975), fontsize=10)
    fig.tight_layout(rect=(0, 0, 1, 0.955))
    fig.suptitle("Recursive 분할기는 청크 끝 조각들 중 길이 합이 overlap 이하이고, 다음 조각을 붙여도 chunk_size 이내인 만큼만 겹친다",
                 x=0.01, ha="left", y=0.995, fontsize=12.5, weight="bold")
    save(fig, "chunk-overlap")


if __name__ == "__main__":
    OUT.mkdir(parents=True, exist_ok=True)
    fig_llm_vs_rag()
    fig_pipeline()
    fig_cos_vs_euc()
    fig_embedding_bars()
    fig_chunk_overlap()
