# Practical Linear Regression Learning Note Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Produce a Korean beginner-level Markdown note that teaches practical regression-model and error-metric decisions through recurring project patterns.

**Architecture:** Create one focused study note under `review-notes/`. It will lead with the business outcome, turn that outcome into a regression target, establish linear regression as the transparent baseline, then use MAE/MSE selection patterns and a compact housing example to guide interpretation.

**Tech Stack:** Markdown, Python, pandas, scikit-learn, repository dataset `src/04_machine_learning/chapter02/usa_housing.csv`.

**Spec:** `docs/superpowers/specs/2026-08-26-practical-linear-regression-learning-note-design.md`

## Global Constraints

- Write learner-facing content in Korean.
- Use the repository's `usa_housing.csv` columns exactly: `Price`, `Bedrooms`, `Bathrooms`, `SquareFeet`, `YearBuilt`, `GarageSpaces`, `LotSize`, `ZipCode`, `CrimeRate`, `SchoolRating`.
- Explain decisions through project outcomes; do not include calculus derivations or a gradient-descent implementation.
- Treat linear regression as a baseline, not a universal best model.
- Explain MAE as an average error in the target unit and MSE as a metric that penalizes large errors more heavily.

---

### Task 1: Write the practical decision framework

**Files:**
- Create: `review-notes/2026-08-26_practical-linear-regression.md`

**Interfaces:**
- Consumes: The scope and quality constraints in the linked specification.
- Produces: Sections for learning goals, regression-task signals, and the five-step project workflow.

- [x] **Step 1: Draft the learner outcome and regression signals**

Write a short opening that distinguishes numeric-target prediction from category prediction. Include examples such as price, expected demand, and delivery time; contrast them with churn/not-churn and spam/not-spam.

- [x] **Step 2: Add the recurring project workflow**

Write this decision flow and explain each decision in one or two Korean sentences:

```text
business question -> numeric target -> simple baseline -> predict -> MAE/MSE -> inspect failures -> next action
```

- [x] **Step 3: Verify the framework against the specification**

Run: `rg -n '회귀|기준선|MAE|MSE|분류' review-notes/2026-08-26_practical-linear-regression.md`

Expected: The opening includes regression identification, linear-regression baseline positioning, and both metrics.

### Task 2: Add model and metric selection patterns

**Files:**
- Modify: `review-notes/2026-08-26_practical-linear-regression.md`

**Interfaces:**
- Consumes: The workflow from Task 1.
- Produces: A comparison table and decision rules that connect desired outcomes to linear regression, MAE, or MSE.

- [x] **Step 1: Write the linear-regression baseline pattern**

Explain that it is useful when a team needs a fast, explainable initial forecast and a clear benchmark. Include the next action when results are poor: inspect features/data and compare a nonlinear model later.

- [x] **Step 2: Write MAE and MSE patterns**

Include this decision table in Korean:

| Desired project outcome | Primary metric | Reason |
| --- | --- | --- |
| Communicate typical error in money/time/quantity | MAE | It retains the target's unit. |
| Avoid rare but severe prediction failures | MSE | It assigns a larger penalty to larger errors. |
| Need both business reporting and risk monitoring | MAE + MSE | Each exposes a different failure pattern. |

- [x] **Step 3: Add guardrails**

State that MAE is not automatically better because it is intuitive, and MSE is not automatically better because it is strict. The choice follows the cost of a large error in the project.

- [x] **Step 4: Verify the selection language**

Run: `rg -n 'MAE|MSE|이상치|단위|큰 오차' review-notes/2026-08-26_practical-linear-regression.md`

Expected: Both metrics are described with their practical purpose and limitation.

### Task 3: Add a housing-price mini practice and learning checks

**Files:**
- Modify: `review-notes/2026-08-26_practical-linear-regression.md`

**Interfaces:**
- Consumes: The selected data schema and the metric rules from Task 2.
- Produces: A runnable scikit-learn code sample, result-interpretation guidance, common mistakes, checklist, and self-check answers.

- [x] **Step 1: Write a compact, runnable baseline example**

Use this code structure, retaining the exact columns:

```python
import pandas as pd
from sklearn.linear_model import LinearRegression
from sklearn.metrics import mean_absolute_error, mean_squared_error
from sklearn.model_selection import train_test_split

df = pd.read_csv("src/04_machine_learning/chapter02/usa_housing.csv")
X = df[["SquareFeet", "Bedrooms", "Bathrooms", "YearBuilt"]]
y = df["Price"]

X_train, X_test, y_train, y_test = train_test_split(
    X, y, test_size=0.2, random_state=42
)

model = LinearRegression()
model.fit(X_train, y_train)
prediction = model.predict(X_test)

mae = mean_absolute_error(y_test, prediction)
mse = mean_squared_error(y_test, prediction)
print(f"MAE: ${mae:,.0f}")
print(f"MSE: {mse:,.0f}")
```

- [x] **Step 2: Explain result interpretation and next actions**

Explain how to interpret MAE as an average price gap, and use a large MSE relative to the team's historical runs as a cue to inspect extreme misses. Include feature review, data-quality review, and nonlinear-model comparison as next actions.

- [x] **Step 3: Add common mistakes and self-check questions**

Include at least three mistakes: evaluating on training data only, treating an error metric as an absolute pass/fail number, and ignoring the business cost of high-error cases. End with questions whose answers test model/metric choice in realistic scenarios.

- [x] **Step 4: Validate Markdown and code syntax**

Run: `python3 - <<'PY'` with a script that extracts fenced Python blocks via `re.findall(r'```python\\n(.*?)```', text, re.S)` and calls `compile(block, '<learning-note>', 'exec')` for every block.

Expected: Each Python code block compiles successfully.

- [x] **Step 5: Final content check**

Run: `rg -n 'TODO|TBD|미정|\[\]' review-notes/2026-08-26_practical-linear-regression.md`

Expected: No matches.
