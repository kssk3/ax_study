"""4번 발표(과적합 제어) 슬라이드용 그림 3장을 생성한다.

생성 그림:
  1. fig1_loss-curve-diagnosis.png   - 과소적합 / 적절한 학습 / 과적합 3단계 손실 곡선
  2. fig2_inverted-dropout.png       - Dropout 적용 전/후 뉴런 출력 값 비교 (p=0.5 예시)
  3. fig3_early-stopping-example.png - patience=3 조기 종료 예시(문서 4-2절의 가상 표)를 그래프로

이 스크립트는 원본 노트북이나 실측 데이터를 변경하지 않는다. 실측 FashionMNIST 학습 곡선은
새로 그리지 않고, chapter04 실습에서 이미 생성된 PNG를 이 폴더로 복사해 함께 사용한다.
"""

from pathlib import Path
import shutil

import matplotlib.pyplot as plt
import numpy as np

OUT_DIR = Path(__file__).parent
OUT_DIR.mkdir(parents=True, exist_ok=True)

plt.rcParams["font.family"] = "AppleGothic"
plt.rcParams["axes.unicode_minus"] = False
plt.rcParams["axes.grid"] = True
plt.rcParams["grid.linestyle"] = ":"
plt.rcParams["grid.alpha"] = 0.5
plt.rcParams["axes.spines.top"] = False
plt.rcParams["axes.spines.right"] = False

TRAIN_COLOR = "#2563eb"
VAL_COLOR = "#dc2626"


# ---------------------------------------------------------------------------
# Fig 1. 과소적합 / 적절한 학습 / 과적합 3단계 손실 곡선
# ---------------------------------------------------------------------------
def make_loss_curve_diagnosis():
    epochs = np.arange(1, 21)

    fig, axes = plt.subplots(1, 3, figsize=(13, 4), sharey=True)

    # (a) Underfitting: 둘 다 높은 채로 정체
    train_under = 1.6 - 0.35 * (1 - np.exp(-epochs / 25))
    val_under = 1.65 - 0.30 * (1 - np.exp(-epochs / 25))

    # (b) Good fit: 함께 감소 후 안정
    train_good = 1.6 * np.exp(-epochs / 6) + 0.15
    val_good = 1.6 * np.exp(-epochs / 6) + 0.20

    # (c) Overfitting: 훈련은 계속 감소, 검증은 중간부터 반등
    train_over = 1.6 * np.exp(-epochs / 6) + 0.05
    turn = 8
    val_over = np.where(
        epochs <= turn,
        1.6 * np.exp(-epochs / 6) + 0.20,
        (1.6 * np.exp(-turn / 6) + 0.20) + 0.045 * (epochs - turn),
    )

    data = [
        ("(a) Underfitting", train_under, val_under, "과소적합: 둘 다 높은 채 정체"),
        ("(b) Good fit", train_good, val_good, "적절한 학습: 함께 감소 후 안정"),
        ("(c) Overfitting", train_over, val_over, "과적합: 검증 손실이 다시 상승"),
    ]

    for ax, (title, train_y, val_y, caption) in zip(axes, data):
        ax.plot(epochs, train_y, color=TRAIN_COLOR, linewidth=2.2, label="Train loss")
        ax.plot(epochs, val_y, color=VAL_COLOR, linewidth=2.2, label="Validation loss")
        ax.set_title(title, fontsize=12, fontweight="bold")
        ax.set_xlabel("Epoch")
        ax.set_xlim(1, 20)
        ax.set_ylim(0, 1.9)

        if "Overfitting" in title:
            ax.axvline(turn, color="gray", linestyle="--", linewidth=1)
            ax.annotate(
                "val loss turns\nupward here",
                xy=(turn, val_over[turn - 1]),
                xytext=(turn + 1.5, 1.2),
                fontsize=9,
                color="#7f1d1d",
                arrowprops=dict(arrowstyle="->", color="#7f1d1d", lw=1),
            )

        ax.text(
            0.5, -0.30, caption, transform=ax.transAxes,
            ha="center", va="top", fontsize=10.5,
        )

    axes[0].set_ylabel("Loss")
    axes[0].legend(loc="upper right", fontsize=9, frameon=False)

    fig.suptitle(
        "Loss Curve Diagnosis: Underfitting vs Good Fit vs Overfitting",
        fontsize=13, fontweight="bold", y=1.03,
    )
    fig.tight_layout()
    out_path = OUT_DIR / "fig1_loss-curve-diagnosis.png"
    fig.savefig(out_path, dpi=170, bbox_inches="tight")
    plt.close(fig)
    print(f"saved: {out_path}")


# ---------------------------------------------------------------------------
# Fig 2. Inverted Dropout: 적용 전 / 적용 후(스케일 보정) 뉴런 출력 비교
# ---------------------------------------------------------------------------
def make_inverted_dropout_figure():
    neurons = ["Neuron 1", "Neuron 2", "Neuron 3", "Neuron 4"]
    original = [1, 2, 3, 4]
    dropped_mask = [False, True, False, True]  # 2, 4번 뉴런이 꺼짐 (p=0.5)
    keep_prob = 0.5
    scaled = [
        0 if dropped else val / keep_prob
        for val, dropped in zip(original, dropped_mask)
    ]

    fig, axes = plt.subplots(1, 2, figsize=(9.5, 4.2), sharey=True)
    x = np.arange(len(neurons))

    # (a) 학습 전 원본 출력
    axes[0].bar(x, original, color="#94a3b8", edgecolor="#334155")
    axes[0].set_title("Before Dropout\n(hidden layer output)", fontsize=11, fontweight="bold")
    for xi, val in zip(x, original):
        axes[0].text(xi, val + 0.15, f"{val}", ha="center", fontsize=10)

    # (b) Dropout(p=0.5) 적용 후: 꺼진 뉴런은 0, 살아남은 뉴런은 1/(1-p)배
    colors = ["#dbeafe" if d else "#2563eb" for d in dropped_mask]
    axes[1].bar(x, scaled, color=colors, edgecolor="#1e3a8a")
    axes[1].set_title(
        "After Dropout (p=0.5, training)\nsurvivors scaled by 1/(1-p)=2x",
        fontsize=11, fontweight="bold",
    )
    for xi, val, dropped in zip(x, scaled, dropped_mask):
        label = "0\n(dropped)" if dropped else f"{val:.0f}\n(x2 scaled)"
        axes[1].text(xi, (val if val else 0.3) + 0.15, label, ha="center", fontsize=9.5)

    for ax in axes:
        ax.set_xticks(x)
        ax.set_xticklabels(neurons, fontsize=9)
        ax.set_ylim(0, 7.5)
        ax.set_ylabel("Output value")

    fig.suptitle(
        "Inverted Dropout Example: [1, 2, 3, 4] -> [2, 0, 6, 0]",
        fontsize=13, fontweight="bold", y=1.04,
    )
    fig.tight_layout()
    out_path = OUT_DIR / "fig2_inverted-dropout.png"
    fig.savefig(out_path, dpi=170, bbox_inches="tight")
    plt.close(fig)
    print(f"saved: {out_path}")


# ---------------------------------------------------------------------------
# Fig 3. patience=3 조기 종료 가상 예시 (문서 4-2절의 표를 그래프로)
# ---------------------------------------------------------------------------
def make_early_stopping_example():
    epochs = np.arange(1, 8)
    train_loss = [0.72, 0.58, 0.47, 0.39, 0.33, 0.28, 0.24]
    val_loss = [0.65, 0.52, 0.44, 0.41, 0.43, 0.42, 0.45]
    best_epoch = 4
    stop_epoch = 7

    fig, ax = plt.subplots(figsize=(8, 5))
    ax.plot(epochs, train_loss, "o-", color=TRAIN_COLOR, linewidth=2.2, label="Train loss")
    ax.plot(epochs, val_loss, "s-", color=VAL_COLOR, linewidth=2.2, label="Validation loss")

    ax.axvline(best_epoch, color="#16a34a", linestyle="--", linewidth=1.5)
    ax.scatter(
        [best_epoch], [val_loss[best_epoch - 1]],
        s=160, facecolors="none", edgecolors="#16a34a", linewidths=2.2, zorder=5,
    )
    ax.annotate(
        f"best epoch = {best_epoch}\n(val loss {val_loss[best_epoch - 1]:.2f})\n-> weights saved",
        xy=(best_epoch, val_loss[best_epoch - 1]),
        xytext=(best_epoch - 2.0, 0.20),
        fontsize=10, color="#14532d", ha="center",
        arrowprops=dict(arrowstyle="->", color="#14532d", lw=1.3),
    )

    ax.axvspan(best_epoch, stop_epoch, color="#fee2e2", alpha=0.5, zorder=0)
    ax.text(
        (best_epoch + stop_epoch) / 2, 0.60,
        "wait 1 -> 2 -> 3\n(no improvement, patience=3)",
        ha="center", fontsize=9.5, color="#7f1d1d",
    )

    ax.axvline(stop_epoch, color="gray", linestyle=":", linewidth=1.3)
    ax.annotate(
        f"epoch {stop_epoch}: training stops\n(patience exhausted)",
        xy=(stop_epoch, train_loss[stop_epoch - 1]),
        xytext=(stop_epoch - 2.3, 0.75),
        fontsize=10, color="#374151",
        arrowprops=dict(arrowstyle="->", color="#374151", lw=1.2),
    )

    ax.set_xlabel("Epoch")
    ax.set_ylabel("Loss")
    ax.set_xticks(epochs)
    ax.set_ylim(0.15, 0.85)
    ax.set_title(
        "Early Stopping Example (patience=3, hypothetical data)",
        fontsize=13, fontweight="bold",
    )
    ax.legend(loc="upper right", fontsize=10, frameon=False)

    fig.tight_layout()
    out_path = OUT_DIR / "fig3_early-stopping-example.png"
    fig.savefig(out_path, dpi=170, bbox_inches="tight")
    plt.close(fig)
    print(f"saved: {out_path}")


def copy_real_fashion_mnist_curve():
    src = (
        OUT_DIR.parent.parent
        / "src/04_machine_learning/chapter04/2026-08-28_pytorch-dnn"
        / "2026-08-28_fashion-mnist-dnn-learning-curve.png"
    )
    dst = OUT_DIR / "fig4_real-fashion-mnist-learning-curve.png"
    if src.exists():
        shutil.copy2(src, dst)
        print(f"copied real experiment curve: {src} -> {dst}")
    else:
        print(f"[warn] real curve not found at expected path: {src}")


if __name__ == "__main__":
    make_loss_curve_diagnosis()
    make_inverted_dropout_figure()
    make_early_stopping_example()
    copy_real_fashion_mnist_curve()
