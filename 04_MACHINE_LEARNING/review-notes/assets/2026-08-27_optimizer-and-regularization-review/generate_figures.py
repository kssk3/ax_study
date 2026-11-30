"""Reproduce the notebook workflows and save portable review figures."""
from pathlib import Path

import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
import numpy as np
import pandas as pd
from sklearn.linear_model import Lasso, LinearRegression, Ridge
from sklearn.metrics import mean_squared_error
from sklearn.model_selection import train_test_split
from sklearn.preprocessing import PolynomialFeatures, StandardScaler


def _project_root(start: Path) -> Path:
    """Walk up from *start* to the directory holding pyproject.toml.

    Locating the root by marker file instead of a fixed parents[N] index
    keeps this script working if the assets folder is ever moved again.
    """
    for candidate in (start, *start.parents):
        if (candidate / "pyproject.toml").is_file():
            return candidate
    raise RuntimeError("project root (pyproject.toml) not found above %s" % start)


ROOT = _project_root(Path(__file__).resolve().parent)
OUT = Path(__file__).resolve().parent
np.random.seed(42)


def gradient_descent_review():
    housing = pd.read_csv(ROOT / "src/04_machine_learning/chapter02/usa_housing.csv")
    subset = housing[(housing["YearBuilt"] > 2015) & (housing["CrimeRate"] < 40)]
    x = subset[["SquareFeet"]].to_numpy()
    y = subset["Price"].to_numpy()

    # 60/20/20 split: 20% held out, then one quarter of the remaining 80%.
    x_tmp, x_test, y_tmp, y_test = train_test_split(x, y, test_size=0.20, random_state=42)
    x_train, x_valid, y_train, y_valid = train_test_split(
        x_tmp, y_tmp, test_size=0.25, random_state=42
    )
    scaler = StandardScaler().fit(x_train)
    x_train = scaler.transform(x_train).ravel()
    x_valid = scaler.transform(x_valid).ravel()
    x_test = scaler.transform(x_test).ravel()

    weight = bias = 0.0
    learning_rate = 0.1
    train_losses, valid_losses = [], []
    for _ in range(1000):
        train_pred = weight * x_train + bias
        valid_pred = weight * x_valid + bias
        train_losses.append(mean_squared_error(y_train, train_pred))
        valid_losses.append(mean_squared_error(y_valid, valid_pred))
        dw = 2 * np.mean((train_pred - y_train) * x_train)
        db = 2 * np.mean(train_pred - y_train)
        weight -= learning_rate * dw
        bias -= learning_rate * db

    test_mse = mean_squared_error(y_test, weight * x_test + bias)
    pd.DataFrame([{
        "rows": len(subset), "train": len(x_train), "validation": len(x_valid), "test": len(x_test),
        "weight_standardized": weight, "bias": bias, "train_mse": train_losses[-1],
        "validation_mse": valid_losses[-1], "test_mse": test_mse,
    }]).to_csv(OUT / "2026-08-27_gradient-descent-metrics.csv", index=False)

    fig, ax = plt.subplots(figsize=(8, 4.8))
    epochs = np.arange(1, 1001)
    ax.plot(epochs, train_losses, label="Train MSE", color="#2563eb", linewidth=2)
    ax.plot(epochs, valid_losses, label="Validation MSE", color="#dc2626", linewidth=2)
    ax.set(title="Gradient descent learning curve", xlabel="Epoch", ylabel="Mean squared error (price²)")
    ax.legend(); ax.grid(alpha=0.25); fig.tight_layout()
    fig.savefig(OUT / "2026-08-27_gradient-descent-learning-curve.png", dpi=180)
    plt.close(fig)


def regularization_review():
    students = pd.read_csv(ROOT / "src/04_machine_learning/chapter03/student-por.csv")
    x = students[["studytime", "freetime", "absences"]]
    y = students["G3"]
    x_train, x_test, y_train, y_test = train_test_split(x, y, test_size=0.20, random_state=42)
    poly = PolynomialFeatures(degree=2, include_bias=False)
    x_train_poly = poly.fit_transform(x_train)
    x_test_poly = poly.transform(x_test)
    names = poly.get_feature_names_out(x.columns)
    scaler = StandardScaler().fit(x_train_poly)
    x_train_scaled = scaler.transform(x_train_poly)
    x_test_scaled = scaler.transform(x_test_poly)
    alphas = np.logspace(-3, 3, 200)
    ridge_coefs, lasso_coefs, ridge_mse, lasso_mse = [], [], [], []
    for alpha in alphas:
        ridge = Ridge(alpha=alpha).fit(x_train_scaled, y_train)
        lasso = Lasso(alpha=alpha, max_iter=20000, tol=1e-4).fit(x_train_scaled, y_train)
        ridge_coefs.append(ridge.coef_); lasso_coefs.append(lasso.coef_)
        ridge_mse.append(mean_squared_error(y_test, ridge.predict(x_test_scaled)))
        lasso_mse.append(mean_squared_error(y_test, lasso.predict(x_test_scaled)))
    ridge_coefs, lasso_coefs = np.array(ridge_coefs), np.array(lasso_coefs)
    best_ridge, best_lasso = int(np.argmin(ridge_mse)), int(np.argmin(lasso_mse))
    pd.DataFrame([{
        "rows": len(students), "train": len(x_train), "test": len(x_test), "expanded_features": len(names),
        "best_ridge_alpha": alphas[best_ridge], "best_ridge_test_mse": ridge_mse[best_ridge],
        "best_lasso_alpha": alphas[best_lasso], "best_lasso_test_mse": lasso_mse[best_lasso],
        "lasso_nonzero_at_best": int(np.count_nonzero(lasso_coefs[best_lasso])),
    }]).to_csv(OUT / "2026-08-27_regularization-metrics.csv", index=False)

    fig, axes = plt.subplots(1, 2, figsize=(13, 5), sharey=True)
    for i, name in enumerate(names):
        axes[0].plot(alphas, ridge_coefs[:, i], label=name)
        axes[1].plot(alphas, lasso_coefs[:, i], label=name)
    for ax, title in zip(axes, ["Ridge (L2): coefficients shrink", "Lasso (L1): coefficients can become zero"]):
        ax.set_xscale("log"); ax.set(title=title, xlabel="alpha (log scale)", ylabel="standardized coefficient")
        ax.grid(alpha=0.25); ax.legend(fontsize=7, ncol=2)
    fig.tight_layout()
    fig.savefig(OUT / "2026-08-27_ridge-lasso-coefficient-paths.png", dpi=180)
    plt.close(fig)

    fig, ax = plt.subplots(figsize=(8, 4.8))
    ax.plot(alphas, ridge_mse, label="Ridge test MSE", color="#2563eb", linewidth=2)
    ax.plot(alphas, lasso_mse, label="Lasso test MSE", color="#dc2626", linewidth=2)
    ax.axvline(alphas[best_ridge], color="#2563eb", linestyle="--", alpha=.7)
    ax.axvline(alphas[best_lasso], color="#dc2626", linestyle="--", alpha=.7)
    ax.set_xscale("log"); ax.set(title="Holdout performance by regularization strength", xlabel="alpha (log scale)", ylabel="Test MSE (G3 score²)")
    ax.legend(); ax.grid(alpha=0.25); fig.tight_layout()
    fig.savefig(OUT / "2026-08-27_regularization-holdout-mse.png", dpi=180)
    plt.close(fig)


if __name__ == "__main__":
    gradient_descent_review()
    regularization_review()
