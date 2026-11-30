# Practical Linear Regression Learning Note Design

## Goal

Create a Korean beginner-level Markdown learning note that teaches practical model and metric selection for regression projects. The note must prioritize recurring project decisions over mathematical derivations.

## Audience

Learners who can run a basic Python notebook and have encountered a linear regression lesson, but need help translating it into project choices.

## Scope

- Explain when a problem is a regression problem.
- Position linear regression as a transparent baseline model.
- Teach a decision pattern for choosing MAE or MSE according to the cost of large prediction errors.
- Use housing-price prediction as the primary example and include a small scikit-learn workflow.
- Include common mistakes and self-check questions.

## Non-goals

- No calculus derivations, gradient-descent implementation, or exhaustive model taxonomy.
- No claims that a single metric is universally best.
- No production deployment, hyperparameter optimization, or model-serving content.

## Document Structure

1. Learning outcomes and a project-first mental model.
2. Signals that identify a regression task.
3. Common workflow: define the target, establish a baseline, measure error, inspect failures, then improve.
4. Selection patterns for linear regression, MAE, and MSE, including examples and cautions.
5. Housing-price mini practice using `usa_housing.csv`, with result interpretation rather than formula derivation.
6. Common mistakes, a one-page decision checklist, and self-check questions with answers.

## Data Flow

`project objective -> target definition -> feature selection -> train linear-regression baseline -> predict -> calculate MAE/MSE -> inspect business-relevant errors -> decide next action`

## Quality Checks

- Every concept is tied to an action or decision a beginner can make in a project.
- Metric descriptions state both the output unit and the behavior toward large errors.
- The code uses the repository's existing `chapter02/usa_housing.csv` schema.
- The Markdown renders cleanly and contains no placeholders.
