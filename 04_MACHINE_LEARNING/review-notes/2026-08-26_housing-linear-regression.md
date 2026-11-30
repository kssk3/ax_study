# 주택 가격 선형 회귀와 오차 지표 복습

## 1. 전체 흐름

두 노트북은 주택 데이터에서 조건에 맞는 행을 고르고, 하나의 특성으로 집값을 예측하는 선형 회귀 과정을 다룬다.

1. `pd.read_csv()`로 `usa_housing.csv`를 읽는다.
2. 불리언 인덱싱으로 분석할 주택만 필터링한다.
3. 특성 `X`와 정답 `y`를 나눈 뒤 `LinearRegression().fit(X, y)`로 모델을 학습한다.
4. `predict()`로 예측값을 만들고, 산점도와 회귀선을 함께 그린다.
5. 실제값과 **같은 행 순서**의 예측값을 사용해 MSE·MAE를 계산한다.

`01.ipynb`에서는 `YearBuilt > 2015` 및 `CrimeRate < 40` 조건을 적용하고, `SquareFeet`로 `Price`를 예측했다. `lesson1.ipynb`에서는 `YearBuilt > 2000` 조건과 `SchoolRating`을 사용했다.

![면적과 실제 가격의 산점도](assets/2026-08-26_housing-linear-regression/2026-08-26_raw-scatter.png)

점들은 같은 면적에서도 가격이 달라질 수 있음을 보여 준다. 따라서 회귀선은 각 점을 정확히 통과하는 선이 아니라, 전체 관계를 가장 잘 요약하려는 선이다.

## 2. 조건 필터링과 새 DataFrame

조건식이 `True`인 행만 남기는 방식이 불리언 인덱싱이다. 원본을 보존하려면 결과를 새 변수에 저장한다.

```python
import pandas as pd

df = pd.read_csv("usa_housing.csv")

# 2000년 이후에 지어진 주택만 선택
filtered_df = df[df["YearBuilt"] > 2000]

# 조건을 여러 개 결합할 때는 각 조건을 괄호로 감싼다.
recent_low_crime_df = df[
    (df["YearBuilt"] > 2015) & (df["CrimeRate"] < 40)
]
```

> ⭐️ `> 2000`과 `>= 2000`은 다르다. 이 데이터에는 2000년에 지어진 행이 있으므로, 과제 조건이 “2000년보다 큰” 경우 `>=`를 쓰면 안 된다.

## 3. 특성·정답과 모델 학습

`X`는 입력 특성, `y`는 맞히려는 정답이다. scikit-learn의 `X`는 열이 하나여도 2차원 DataFrame 형태여야 한다.

```python
from sklearn.linear_model import LinearRegression

X = filtered_df[["SchoolRating"]]  # 대괄호가 2개: DataFrame
y = filtered_df["Price"]            # 대괄호가 1개: Series

model = LinearRegression()
model.fit(X, y)

print(model.coef_)
print(model.intercept_)
```

학습된 단순 선형 회귀식은 다음과 같이 읽는다.

```text
예측 가격 = coef_ × 특성값 + intercept_
```

`01.ipynb`의 면적 모델은 기울기 `210.232...`, 절편 `-176577.398...`을 출력했다. 즉 이 학습 데이터에서는 면적이 1제곱피트 증가할 때 예측 가격이 약 210달러 증가하는 방향이다. 이는 인과관계 증명이 아니라 이 데이터와 필터 조건에서 찾은 선형 관계다.

## 4. 예측값과 회귀선 시각화

학습 후에는 같은 입력 `X`에 대해 `predict()`를 호출해 예측값을 만든다.

```python
y_pred = model.predict(X)
```

회귀선을 그릴 때는 X축 기준으로 정렬한 별도 데이터를 사용하면 왼쪽에서 오른쪽 방향으로 선이 그려진다.

```python
import matplotlib.pyplot as plt

X_plot = X.sort_values(by="SchoolRating")
y_pred_plot = model.predict(X_plot)

plt.scatter(X, y, color="dodgerblue", alpha=0.5,
            edgecolor="white", label="Actual data")
plt.plot(X_plot, y_pred_plot, color="crimson", linewidth=3,
         label="Regression line")
plt.xlabel("School rating")
plt.ylabel("Price ($)")
plt.title("Linear Regression: School Rating vs Price")
plt.legend()
plt.grid(True, linestyle="--")
plt.show()
```

![실제 가격과 회귀선](assets/2026-08-26_housing-linear-regression/2026-08-26_regression-line.png)

단순 선형 회귀에서는 모든 예측점이 하나의 직선 위에 있으므로, X를 정렬하지 않아도 선의 기하학적 모양이 크게 달라지지 않을 수 있다. 정렬의 목적은 모델 성능을 바꾸는 것이 아니라, 선을 일관된 X축 순서로 그려 불필요한 되짚기 연결을 피하는 것이다.

> ⭐️ 그래프용 예측값 `y_pred_plot`은 정렬된 `X_plot`과 짝이다. 평가에는 사용하지 않는다.

## 5. MSE와 MAE: 실제값과 예측값의 순서를 맞추기

MSE와 MAE는 각 행의 실제값과 그 **같은 행의 예측값**을 비교한다.

```python
from sklearn.metrics import mean_squared_error, mean_absolute_error

# 평가용 예측값: 원래 X의 행 순서를 유지
y_pred = model.predict(X)

mse = mean_squared_error(y, y_pred)
mae = mean_absolute_error(y, y_pred)

print(f"MSE: {mse:.2f}")
print(f"MAE: {mae:.2f}")
```

| 지표 | 계산 | 해석 |
| --- | --- | --- |
| MSE | 오차를 제곱한 뒤 평균 | 큰 오차에 더 큰 벌점을 준다. 단위는 가격의 제곱이다. |
| MAE | 오차의 절댓값을 평균 | 평균적으로 가격 예측이 얼마나 벗어났는지 가격 단위로 읽기 쉽다. |

`01.ipynb`에서 출력된 학습 데이터 기준 값은 MSE `12,374,713,026.51`, MAE `83,721.47`이다. 이는 학습에 사용한 데이터를 다시 평가한 값이므로, 새 주택에도 잘 맞는다는 보장은 하지 않는다. 일반화 성능을 확인하려면 학습·테스트 데이터를 분리해야 한다.

### 비교: 그래프용 정렬 예측값과 평가용 예측값

**올바른 평가 방식**

```python
# X와 y_pred가 같은 원래 행 순서
y_pred = model.predict(X)
mse = mean_squared_error(y, y_pred)
```

**잘못된 평가 방식**

```python
# X_sorted의 예측값은 정렬된 순서이므로 y와 직접 비교하면 안 됨
X_sorted = X.sort_values(by="SchoolRating")
y_pred_sorted = model.predict(X_sorted)
mse = mean_squared_error(y, y_pred_sorted)  # 순서 불일치
```

| 목적 | 입력 데이터 | 예측값 | `y`와 함께 오차 계산 |
| --- | --- | --- | --- |
| 회귀선 그리기 | `X_plot`처럼 정렬된 X | `y_pred_plot` | 하지 않음 |
| 모델 평가 | 원래 순서의 `X` | `y_pred` | 함 |

작은 예시에서 순서가 맞는 예측의 MSE는 `175.00`이지만, 같은 예측값을 다른 순서로 비교하면 `20,175.00`으로 왜곡된다. 이 비교 예시는 표준 Python으로 실행해 확인했다.

`lesson1.ipynb`의 마지막 셀은 `y`와 `y_pred_sorted`를 비교하므로 평가 순서가 맞지 않는다. `y_pred = model.predict(X)`를 별도로 만든 뒤 그 값으로 MSE·MAE를 계산해야 한다.

> ⭐️ MSE와 MAE는 오차가 작을수록 좋다. 다만 가격처럼 규모가 큰 목표값에서는 MSE의 절대값이 매우 커질 수 있으므로, MAE와 함께 읽고 필요하면 테스트 세트의 지표도 확인한다.
