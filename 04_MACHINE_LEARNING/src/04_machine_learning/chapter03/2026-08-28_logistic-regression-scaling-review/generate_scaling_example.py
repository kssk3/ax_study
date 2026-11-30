"""Verify leakage-safe scaling patterns on the local Iris CSV."""

from pathlib import Path

import matplotlib.pyplot as plt
import pandas as pd
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import accuracy_score
from sklearn.model_selection import KFold, cross_val_score, train_test_split
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import StandardScaler


HERE = Path(__file__).resolve().parent
CHAPTER_DIR = HERE.parent
CSV_PATH = CHAPTER_DIR / "Iris.csv"
FIGURE_PATH = HERE / "2026-08-28_iris-feature-scales-before-after.png"
SEED = 42


def test_accuracy(X: pd.DataFrame, y: pd.Series, scaled: bool) -> float:
    X_train, X_test, y_train, y_test = train_test_split(
        X, y, test_size=0.2, random_state=SEED, stratify=y
    )
    if scaled:
        model = Pipeline(
            [
                ("scaler", StandardScaler()),
                ("model", LogisticRegression(max_iter=1000)),
            ]
        )
    else:
        model = LogisticRegression(max_iter=1000)
    model.fit(X_train, y_train)
    return accuracy_score(y_test, model.predict(X_test))


def main() -> None:
    df = pd.read_csv(CSV_PATH)
    feature_sets = {
        "two_sepal": ["SepalLengthCm", "SepalWidthCm"],
        "four_all": [
            "SepalLengthCm",
            "SepalWidthCm",
            "PetalLengthCm",
            "PetalWidthCm",
        ],
    }
    y = df["Species"]

    for name, columns in feature_sets.items():
        X = df[columns]
        raw_accuracy = test_accuracy(X, y, scaled=False)
        scaled_accuracy = test_accuracy(X, y, scaled=True)
        print(
            f"{name}: raw_test_accuracy={raw_accuracy:.4f} "
            f"scaled_test_accuracy={scaled_accuracy:.4f}"
        )

    X_train, _, y_train, _ = train_test_split(
        df[feature_sets["four_all"]],
        y,
        test_size=0.2,
        random_state=SEED,
        stratify=y,
    )
    cv = KFold(n_splits=5, shuffle=True, random_state=SEED)
    pipeline = Pipeline(
        [
            ("scaler", StandardScaler()),
            ("model", LogisticRegression(max_iter=1000)),
        ]
    )
    scores = cross_val_score(pipeline, X_train, y_train, cv=cv)
    print(f"scaled_four_feature_cv_scores={scores.round(4)}")
    print(f"scaled_four_feature_cv_mean={scores.mean():.4f}")

    scaler = StandardScaler().fit(df[feature_sets["four_all"]])
    standardized = pd.DataFrame(
        scaler.transform(df[feature_sets["four_all"]]),
        columns=feature_sets["four_all"],
    )
    fig, axes = plt.subplots(1, 2, figsize=(12, 4.5), sharey=False)
    axes[0].boxplot(
        [df[column] for column in feature_sets["four_all"]], tick_labels=feature_sets["four_all"]
    )
    axes[0].set_title("Raw feature values (cm)")
    axes[0].set_ylabel("Value")
    axes[0].tick_params(axis="x", rotation=35)
    axes[0].grid(axis="y", linestyle=":", alpha=0.5)
    axes[1].boxplot(
        [standardized[column] for column in feature_sets["four_all"]],
        tick_labels=feature_sets["four_all"],
    )
    axes[1].set_title("After StandardScaler")
    axes[1].set_ylabel("Standardized value")
    axes[1].tick_params(axis="x", rotation=35)
    axes[1].grid(axis="y", linestyle=":", alpha=0.5)
    fig.tight_layout()
    fig.savefig(FIGURE_PATH, dpi=160)
    print(f"figure={FIGURE_PATH}")


if __name__ == "__main__":
    main()
