"""Study figures for review-notes/2026-11-16_pgvector-metadata-filter-incremental-indexing.md.

Two steps, so that behavior data comes from the lesson's own environment:

1. data  - run in the project env (Level 1); executes the real langchain-core
           index() with in-memory record manager / vector store and a fake
           embedding (no network), and writes 2026-11-16_cleanup-modes.json.
     <12_rag/chapter02>/.venv/bin/python -I <this file> data
2. plot  - run anywhere matplotlib is available; reads only the JSON + stdlib/numpy.
     uv run --no-project --with matplotlib python <this file> plot [out_dir]
"""
import json
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
PREFIX = "2026-11-16_"
DATA = HERE / f"{PREFIX}cleanup-modes.json"
MODE = sys.argv[1] if len(sys.argv) > 1 else "plot"

if MODE == "data":
    import warnings
    from importlib.metadata import version

    warnings.filterwarnings("ignore")  # SHA-1 notice; covered in the note
    from langchain_core.documents import Document
    from langchain_core.embeddings import DeterministicFakeEmbedding
    from langchain_core.indexing import InMemoryRecordManager, index
    from langchain_core.vectorstores import InMemoryVectorStore

    def doc(label, text, src, cat, year):
        return label, Document(page_content=text,
                               metadata={"source": src, "category": cat, "year": year})

    LIB26 = doc("도서관 규정 2026 (5권·14일)",
                "[도서관 규정] 학부생은 최대 5권까지 14일간 대출 가능합니다.",
                "rules_library.txt", "library", 2026)
    SCH = doc("장학금 규정 2026",
              "[장학금 규정] 직전 학기 평점 3.5 이상 시 장학금 대상입니다.",
              "rules_scholarship.txt", "scholarship", 2026)
    LIB27 = doc("개정 도서관 규정 2027 (7권·21일)",
                "[개정 도서관 규정] 학부생은 최대 7권까지 21일간 대출 가능합니다.",
                "rules_library.txt", "library", 2027)
    LABEL = {d.page_content: lbl for lbl, d in (LIB26, SCH, LIB27)}

    def store_view(vs):
        return sorted(
            [{"label": LABEL[v["text"]], "source": v["metadata"]["source"]}
             for v in vs.store.values()],
            key=lambda r: r["label"])

    def scenario(cleanup, second):
        rm = InMemoryRecordManager(namespace="figure")
        rm.create_schema()
        vs = InMemoryVectorStore(embedding=DeterministicFakeEmbedding(size=8))
        first = index([LIB26[1], SCH[1]], rm, vs, cleanup=cleanup, source_id_key="source")
        before = store_view(vs)
        res = index([d for _, d in second], rm, vs, cleanup=cleanup, source_id_key="source")
        return {"cleanup": cleanup, "first": first, "before": before,
                "input": [{"label": lbl, "source": d.metadata["source"]} for lbl, d in second],
                "second": res, "after": store_view(vs)}

    out = {
        "langchain-core": version("langchain-core"),
        "python": sys.version.split()[0],
        "note": "InMemoryRecordManager + InMemoryVectorStore + DeterministicFakeEmbedding",
        "scenarios": {
            "incremental": scenario("incremental", [LIB27]),
            "full": scenario("full", [LIB27]),
        },
    }
    DATA.write_text(json.dumps(out, ensure_ascii=False, indent=1), encoding="utf-8")
    print("wrote", DATA)
    sys.exit(0)

import matplotlib  # noqa: E402
matplotlib.use("Agg")
import matplotlib.pyplot as plt  # noqa: E402
from matplotlib import font_manager  # noqa: E402
from matplotlib.patches import FancyBboxPatch, FancyArrowPatch  # noqa: E402
import numpy as np  # noqa: E402

OUT = Path(sys.argv[2]) if len(sys.argv) > 2 else HERE

# --- theme (dataviz reference palette, light) ---
SURFACE = "#fcfcfb"
INK = "#0b0b0b"
INK2 = "#52514e"
MUTED = "#a3a29c"
GRID = "#e6e5e0"
BLUE, ORANGE, AQUA = "#2a78d6", "#eb6834", "#1baf7a"
BLUE_T, ORANGE_T, AQUA_T, GRAY_T = "#e3eefb", "#fde8df", "#dcf3ea", "#efeee9"
RED = "#e34948"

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


def box(ax, x, y, w, h, text, fill, edge, size=10.5, weight="normal", color=INK, ls="-"):
    ax.add_patch(FancyBboxPatch((x, y), w, h, boxstyle="round,pad=0.02,rounding_size=0.12",
                                fc=fill, ec=edge, lw=1.4, linestyle=ls))
    ax.text(x + w / 2, y + h / 2, text, ha="center", va="center", fontsize=size,
            weight=weight, color=color, linespacing=1.35)


def arrow(ax, x1, y1, x2, y2, color=INK2, text=None, tx=0.0, ty=0.0):
    ax.add_patch(FancyArrowPatch((x1, y1), (x2, y2), arrowstyle="-|>", mutation_scale=13,
                                 color=color, lw=1.5, shrinkA=0, shrinkB=0))
    if text:
        ax.text((x1 + x2) / 2 + tx, (y1 + y2) / 2 + ty, text, ha="center", va="center",
                fontsize=9.5, color=INK2, bbox=dict(fc=SURFACE, ec="none", pad=1.5))


def canvas(w, h, xlim, ylim):
    fig, ax = plt.subplots(figsize=(w, h))
    ax.set_xlim(*xlim)
    ax.set_ylim(*ylim)
    ax.axis("off")
    return fig, ax


# 1) cosine: direction, not length ------------------------------------------------
def fig_cosine_angles():
    q = np.array([1.0, 0.0])
    others = [  # illustrative inputs; values computed below
        ("같은 방향 [2, 0]", np.array([2.0, 0.0]), (0.0, -0.22)),
        ("45도 [1, 1]", np.array([1.0, 1.0]), (0.08, 0.08)),
        ("직각 [0, 1]", np.array([0.0, 1.0]), (0.08, 0.06)),
        ("반대 [-1, 0]", np.array([-1.0, 0.0]), (0.0, -0.22)),
    ]
    fig, ax = plt.subplots(figsize=(8.2, 5.0))
    ax.axhline(0, color=GRID, lw=1, zorder=0)
    ax.axvline(0, color=GRID, lw=1, zorder=0)
    for name, v, (dx, dy) in others:
        ax.annotate("", xy=v, xytext=(0, 0),
                    arrowprops=dict(arrowstyle="-|>", color=ORANGE, lw=2.0, mutation_scale=14))
        sim = float(q @ v / np.linalg.norm(q) / np.linalg.norm(v))
        ha = "right" if v[0] < 0 else ("left" if v[1] > 0 else "center")
        ax.text(v[0] + dx, v[1] + dy, f"{name}\n유사도 {sim:+.2f} · 거리 {1 - sim:.2f}",
                ha=ha, va="top" if dy < 0 else "bottom", fontsize=9.5, color=INK, linespacing=1.3)
    # query drawn last, with a surface ring so it stays visible on top of [2, 0]
    ax.annotate("", xy=q, xytext=(0, 0),
                arrowprops=dict(arrowstyle="-|>", color=SURFACE, lw=6.0, mutation_scale=18))
    ax.annotate("", xy=q, xytext=(0, 0),
                arrowprops=dict(arrowstyle="-|>", color=BLUE, lw=2.6, mutation_scale=16))
    ax.text(0.5, -0.1, "기준 벡터 q = [1, 0]", ha="center", va="top", fontsize=10,
            color=BLUE, weight="bold")
    ax.set_xlim(-1.75, 2.75)
    ax.set_ylim(-0.6, 1.45)
    ax.set_aspect("equal")
    ax.set_xticks([-1, 0, 1, 2])
    ax.set_yticks([0, 1])
    for s in ("top", "right"):
        ax.spines[s].set_visible(False)
    ax.set_title("코사인은 길이가 아니라 방향을 본다: [2, 0]은 q보다 두 배 길어도 거리 0",
                 fontsize=12, loc="left", pad=10)
    fig.text(0.02, -0.02, "코사인 거리 = 1 - 코사인 유사도 · 범위 0~2 (예시 벡터로 계산)",
             fontsize=9, color=INK2)
    save(fig, "cosine-angles")


# 2) recorded scores: distance vs relevance ---------------------------------------
def fig_score_direction():
    names = ["제2조 (대출 권수·기간) — 정답", "제1조 (대출자격)", "제3조 (연체·제재)"]
    dist = [0.4439, 0.5774, 0.7499]  # recorded notebook values (02_05.ipynb)
    rel = [round(1 - d, 4) for d in dist]  # recomputed: 1 - distance
    colors = [BLUE, MUTED, MUTED]
    fig, axes = plt.subplots(1, 2, figsize=(10.5, 3.3), sharey=True)
    panels = [
        (axes[0], dist, "코사인 거리 — 작을수록 가깝다", "기록된 노트북 값 (similarity_search_with_score)"),
        (axes[1], rel, "관련도 = 1 - 거리 — 클수록 관련 있다", "재계산 값 (실제 호출 결과 아님)"),
    ]
    y = np.arange(len(names))[::-1]
    for ax, vals, title, sub in panels:
        ax.barh(y, vals, color=colors, height=0.55, edgecolor=SURFACE, linewidth=2)
        for yi, v in zip(y, vals):
            ax.text(v + 0.015, yi, f"{v:.4f}", va="center", fontsize=10, color=INK)
        ax.set_xlim(0, 1.0)
        ax.set_xticks([0, 0.25, 0.5, 0.75, 1.0])
        ax.grid(axis="x", color=GRID, lw=0.8)
        ax.set_axisbelow(True)
        for s in ("top", "right"):
            ax.spines[s].set_visible(False)
        ax.set_title(title, fontsize=11.5, loc="left", pad=18)
        ax.text(0, 1.02, sub, transform=ax.transAxes, fontsize=9, color=INK2)
    axes[0].set_yticks(y)
    axes[0].set_yticklabels(names)
    fig.suptitle("같은 검색 결과라도 점수 종류에 따라 '좋은 방향'이 반대다", x=0.01, ha="left",
                 fontsize=12.5, y=1.08)
    save(fig, "score-direction")


# 3) index() decision flow ---------------------------------------------------------
def fig_index_flow():
    fig, ax = canvas(12.0, 5.9, (0, 12), (0, 5.9))
    box(ax, 0.2, 2.35, 1.9, 0.95, "입력 Document\n(본문 + metadata)", BLUE_T, BLUE)
    box(ax, 2.6, 2.35, 2.1, 0.95, "해시 계산\n본문 해시 + metadata 해시", BLUE_T, BLUE, size=9.5)
    box(ax, 5.2, 2.35, 1.9, 0.95, "장부(RecordManager)에\n같은 해시가 있나?", GRAY_T, INK2, size=9.5)
    arrow(ax, 2.1, 2.82, 2.6, 2.82)
    arrow(ax, 4.7, 2.82, 5.2, 2.82)
    # yes branch
    box(ax, 7.75, 3.9, 1.7, 0.85, "force_update\n=True 인가?", GRAY_T, INK2)
    arrow(ax, 6.15, 3.3, 7.75, 4.32, text="있음", tx=-0.25, ty=0.2)
    box(ax, 10.3, 4.75, 1.5, 0.7, "num_updated\n다시 씀", AQUA_T, AQUA, size=9.5)
    box(ax, 10.3, 3.2, 1.5, 0.7, "num_skipped\n임베딩 안 함", GRAY_T, MUTED, size=9.5)
    arrow(ax, 9.45, 4.55, 10.3, 5.1, text="예", tx=-0.1, ty=0.22)
    arrow(ax, 9.45, 4.1, 10.3, 3.55, text="아니오", tx=-0.1, ty=-0.24)
    # no branch
    box(ax, 7.75, 1.0, 1.7, 0.85, "벡터 저장소에 추가\n(임베딩 호출)", ORANGE_T, ORANGE)
    arrow(ax, 6.15, 2.35, 7.75, 1.42, text="없음", tx=-0.25, ty=-0.2)
    box(ax, 10.3, 1.07, 1.5, 0.7, "num_added", ORANGE_T, ORANGE, size=9.5)
    arrow(ax, 9.45, 1.42, 10.3, 1.42)
    # cleanup
    ax.plot([0.2, 11.8], [0.72, 0.72], color=GRID, lw=1)
    ax.text(0.2, 0.42, "cleanup → num_deleted (삭제 시점은 모드마다 다름)", fontsize=10, weight="bold", va="center")
    ax.text(0.2, 0.08, "incremental: 배치마다 쓰기 직후, 이번에 나온 source의 옛 해시 삭제   ·   "
            "full: 모든 배치가 끝난 뒤, 이번에 안 넘어온 문서 삭제   ·   None: 삭제 안 함", fontsize=9.5, color=INK2, va="center")
    ax.text(0.2, 5.6, "index()는 '수정'을 따로 알지 못한다: 내용이 바뀌면 해시가 바뀌어 '추가 + 옛 버전 삭제'가 된다",
            fontsize=12, weight="bold")
    ax.text(0.2, 5.25, "langchain-core 1.8.0 indexing/api.py 의 판단 순서를 그린 개념도", fontsize=9, color=INK2)
    save(fig, "index-flow")


# 4) incremental vs full (Level 1 data) ------------------------------------------
def fig_cleanup_modes():
    data = json.loads(DATA.read_text(encoding="utf-8"))
    sc = data["scenarios"]
    fig, ax = canvas(11.0, 6.6, (0, 11), (0, 6.6))
    cols = {"before": 0.3, "input": 4.0, "after": 7.7}
    heads = {"before": "1차 인덱싱 후 저장소", "input": "2차에 넘긴 문서", "after": "2차 인덱싱 후 저장소"}
    for k, x in cols.items():
        ax.text(x + 1.5, 5.8, heads[k], ha="center", fontsize=10.5, weight="bold", color=INK2)
    lanes = [("incremental", 3.95), ("full", 1.15)]

    def style(label):
        if label.startswith("장학"):
            return AQUA_T, AQUA
        if label.startswith("개정"):
            return ORANGE_T, ORANGE
        return BLUE_T, BLUE

    for mode, ybase in lanes:
        s = sc[mode]
        ax.text(0.3, ybase + 1.5, f'cleanup="{mode}"', fontsize=11, weight="bold")
        r = s["second"]
        ax.text(10.7, ybase + 1.5,
                f'added {r["num_added"]} · skipped {r["num_skipped"]} · deleted {r["num_deleted"]}',
                ha="right", fontsize=9.5, color=INK2)
        for key in ("before", "input", "after"):
            items = s[key]
            for i, it in enumerate(items):
                fill, edge = style(it["label"])
                box(ax, cols[key], ybase + 0.72 - i * 0.68, 3.0, 0.55, it["label"], fill, edge, size=9.5)
        # deleted ghosts in the after column
        after_labels = {it["label"] for it in s["after"]}
        gone = [it for it in s["before"] if it["label"] not in after_labels]
        start = len(s["after"])
        for j, it in enumerate(gone):
            yb = ybase + 0.72 - (start + j) * 0.68
            box(ax, cols["after"], yb, 3.0, 0.55, f'삭제됨: {it["label"]}', SURFACE, RED,
                size=9.5, color=RED, ls="--")
        arrow(ax, 3.4, ybase + 0.72, 3.95, ybase + 0.72)
        arrow(ax, 7.1, ybase + 0.72, 7.65, ybase + 0.72)
    ax.plot([0.3, 10.7], [3.12, 3.12], color=GRID, lw=1)
    ax.text(0.3, 6.25, "도서관 문서만 다시 넘기면: incremental은 장학금 규정을 지키고, full은 지운다",
            fontsize=12, weight="bold")
    ax.text(0.3, 0.05,
            f"로컬 실행 결과 (langchain-core {data['langchain-core']}, 인메모리 장부·저장소, 가짜 임베딩) — 노트 6.4절 실험 F·G",
            fontsize=9, color=INK2)
    save(fig, "cleanup-modes")


if __name__ == "__main__":
    if MODE != "plot":
        sys.exit(f"unknown mode {MODE!r}; use 'data' or 'plot'")
    fig_cosine_angles()
    fig_score_direction()
    fig_index_flow()
    fig_cleanup_modes()
