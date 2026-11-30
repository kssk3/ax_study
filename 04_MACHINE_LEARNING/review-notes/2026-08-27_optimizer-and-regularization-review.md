# 경사하강법·데이터 분할·규제 모델 복습

대상 노트북: `chapter02/02.ipynb`, `chapter02/lesson2.ipynb`, `chapter03/01.ipynb`, `chapter03/lesson01.ipynb`

## 한 문장 학습 목표

**훈련 오차가 낮다는 사실만으로 모델을 믿지 말고, 데이터를 올바르게 분할·스케일링한 뒤 검증/테스트 오차와 규제 경로를 함께 읽는다.**

## 1. 네 노트북을 하나의 흐름으로 연결하기

| 단계 | 사용하는 데이터 | 핵심 질문 | 노트북 |
| --- | --- | --- | --- |
| 1 | `usa_housing.csv` | 특성들의 단위가 다를 때 어떻게 안정적으로 학습할까? | 2장 `02.ipynb` |
| 2 | `usa_housing.csv` | 보지 않은 데이터에서도 성능을 확인하려면? | 2장 `02.ipynb`, `lesson2.ipynb` |
| 3 | `usa_housing.csv` | MSE의 기울기를 따라 가중치와 편향을 어떻게 갱신할까? | 2장 `02.ipynb` |
| 4 | `student-por.csv` | 여러 특성과 다항/상호작용 특성을 쓰면 무엇이 위험해질까? | 3장 `01.ipynb`, `lesson01.ipynb` |
| 5 | `student-por.csv` | Ridge와 Lasso가 과도한 계수를 어떻게 제어할까? | 3장 `01.ipynb`, `lesson01.ipynb` |

## 2. 경사하강법: 오차가 줄어드는 방향으로 한 걸음씩

주택 면적 하나로 가격을 예측하면 모델은 다음 식을 학습한다.

$$
\hat y = w x + b
$$

여기서 `w`는 면적의 영향력, `b`는 기본 가격(절편)이다. MSE를 최소화하기 위해 매 에포크마다 다음처럼 갱신한다.

$$
w \leftarrow w - \eta\frac{2}{N}\sum(\hat y-y)x, \qquad b \leftarrow b - \eta\frac{2}{N}\sum(\hat y-y)
$$

- `η`(learning rate)는 한 번에 움직이는 보폭이다. 너무 크면 최저점을 지나쳐 발산하고, 너무 작으면 매우 느리다.
- 특성의 단위가 크면 기울기도 커져 같은 `η`가 위험해질 수 있다. 그래서 `StandardScaler`로 훈련 특성을 평균 0, 표준편차 1로 바꾼다.
- 손실은 반드시 **훈련**과 **검증**으로 나누어 기록한다. 훈련 손실만 보면 암기(과적합)를 알아차릴 수 없다.

### 실행으로 확인한 학습 곡선

`02.ipynb`의 필터(`YearBuilt > 2015`, `CrimeRate < 40`)를 그대로 적용하면 10행만 남는다. 고정 시드 42, 60/20/20 분할, 훈련 세트로만 스케일러 적합, `learning_rate=0.1`, 1,000 에포크로 재현했다.

![경사하강법 학습·검증 MSE](assets/2026-08-27_optimizer-and-regularization-review/2026-08-27_gradient-descent-learning-curve.png)

관찰: 초기에 두 손실이 빠르게 감소한 뒤 안정화된다. 최종 훈련 MSE는 `13,003,599,360.62`, 검증 MSE는 `44,435,757,568.80`, 테스트 MSE는 `4,648,744,673.46`이었다. 표본이 단 10개(훈련 6·검증 2·테스트 2)라 분할에 따른 변동이 매우 크므로, 이 숫자는 일반화 성능의 확정값이 아니라 **작은 표본 평가의 불안정성**도 보여 주는 관찰값이다.

### 데이터 분할의 정확한 비율

```python
# 1차: 전체의 20%를 테스트로 고정
X_tmp, X_test, y_tmp, y_test = train_test_split(X, y, test_size=0.20, random_state=42)

# 2차: 남은 80%의 25% = 전체의 20%를 검증으로 분리
X_train, X_valid, y_train, y_valid = train_test_split(
    X_tmp, y_tmp, test_size=0.25, random_state=42
)

# fit은 훈련 데이터에만, transform은 나머지에도 적용
scaler = StandardScaler().fit(X_train)
X_train = scaler.transform(X_train)
X_valid = scaler.transform(X_valid)
X_test = scaler.transform(X_test)
```

`02.ipynb`의 두 번째 분할은 `test_size=0.2`라 실제 비율이 64/16/20이다. `lesson2.ipynb`의 `0.25`가 60/20/20 의도에 맞다. 또한 스케일러를 분할 전에 전체 데이터에 `fit`하면 검증/테스트의 평균·표준편차가 훈련에 섞이는 데이터 누수가 생긴다. `fit`은 훈련 데이터에만 하는 습관이 중요하다.

> `lesson2.ipynb`는 가중치·학습률·손실 리스트를 초기화하는 셀까지 포함하고, 실제 경사하강법 반복문과 검증 손실 계산은 아직 작성되어 있지 않다. 위 반복문을 이어서 구현하면 된다.

## 3. 다중 회귀와 특성 공학: 표현력에는 대가가 있다

3장에서는 학생의 최종 성적 `G3`를 다음 세 특성으로 설명한다.

```python
X = df[["studytime", "freetime", "absences"]]
y = df["G3"]
```

`PolynomialFeatures(degree=2, include_bias=False)`는 세 기본 특성을 9개로 확장한다.

```text
studytime, freetime, absences,
studytime², studytime·freetime, studytime·absences,
freetime², freetime·absences, absences²
```

이 확장은 “자습 시간이 늘어나는 효과가 일정하지 않은가?” 또는 “자습과 결석이 함께 있을 때 효과가 달라지는가?”를 표현할 수 있게 한다. 반면 원본 변수와 제곱/상호작용 변수는 서로 강하게 얽히기 쉬워 계수가 불안정해지고 과적합 위험이 커진다. 이를 다중공선성이라고 한다.

## 4. Ridge와 Lasso: 계수 경로 읽기

두 모델은 예측 오차(MSE)에 계수 크기 패널티를 더한다. 절편은 일반적으로 규제하지 않는다.

| 모델 | 목적 함수의 패널티 | 계수 변화 | 언제 특히 유용한가 |
| --- | --- | --- | --- |
| Ridge (L2) | `α Σw²` | 모든 계수를 부드럽게 0 쪽으로 축소 | 서로 비슷한 정보를 가진 특성을 함께 유지하고 싶을 때 |
| Lasso (L1) | `α Σ\|w\|` | 일부 계수를 정확히 0으로 만들어 제거 | 간결한 변수 선택이 필요할 때 |

![Ridge와 Lasso의 계수 경로](assets/2026-08-27_optimizer-and-regularization-review/2026-08-27_ridge-lasso-coefficient-paths.png)

관찰: alpha가 커질수록 Ridge의 모든 계수는 완만하게 작아지지만 남아 있다. Lasso는 alpha가 커지면서 여러 계수를 정확히 0으로 만든다. 따라서 “Lasso가 더 좋다”가 아니라, 0이 된 특성을 제거해도 새 데이터 성능이 유지되는지를 검증해야 한다.

## 5. alpha는 그래프가 아니라 holdout 성능으로 고른다

다음 그래프는 `student-por.csv` 649행을 시드 42로 훈련 519행/테스트 130행으로 나누고, **훈련 세트에서만** 다항 변환과 표준화를 적합해 생성했다. alpha 후보는 `0.001`부터 `1000`까지 로그 간격 200개다.

![규제 강도별 테스트 MSE](assets/2026-08-27_optimizer-and-regularization-review/2026-08-27_regularization-holdout-mse.png)

관찰된 최저점은 Ridge `alpha≈76.634`, 테스트 MSE `9.143`이고, Lasso `alpha≈0.0244`, 테스트 MSE `9.038`이다. 이 분할에서 최적 Lasso는 9개 확장 특성 중 5개만 0이 아니었다. 다만 테스트 세트를 alpha 선택에 반복 사용하면 낙관적으로 치우친다. 실전에서는 훈련 세트를 다시 훈련/검증으로 나누거나 교차 검증으로 alpha를 고른 뒤, 마지막에 한 번만 테스트 세트를 확인한다.

## 6. 바로 적용할 체크리스트

1. `X`, `y`를 정하고 테스트 세트를 먼저 분리한다.
2. `fit_transform(X_train)`만 수행한다. 검증/테스트에는 `transform()`만 쓴다.
3. 경사하강법은 train/validation MSE를 함께 기록한다.
4. 다항 확장 뒤에는 특성 수와 계수 경로를 확인한다.
5. alpha는 로그 간격 후보로 탐색하고 검증 성능으로 선택한다.
6. 최종 테스트 평가는 단 한 번만 보고, 작은 데이터에서는 분할 변동을 함께 경계한다.

## 7. 스스로 점검하기

1. `StandardScaler`를 테스트 데이터까지 포함해 `fit`하면 왜 문제가 되는가?
2. 1차 분할에서 테스트 20%를 남긴 후, 남은 데이터의 `test_size=0.25`가 전체 검증 20%가 되는 이유는?
3. alpha가 커질 때 Ridge와 Lasso의 계수가 각각 어떻게 달라지는가?
4. Lasso가 어떤 특성을 0으로 만들었다고 해서 그 특성이 항상 현실에서 무의미하다고 말할 수 없는 이유는?

### 정답 핵심

1. 테스트 분포 정보를 훈련 과정에 미리 사용한 데이터 누수이기 때문이다.
2. `0.8 × 0.25 = 0.2`이기 때문이다.
3. Ridge는 모두 축소하고, Lasso는 일부를 정확히 0으로 만든다.
4. 선택 결과는 데이터, 분할, alpha 및 서로 상관된 다른 특성에 따라 달라지는 모델의 판단이기 때문이다.

## 재현 방법

프로젝트 루트에서 다음을 실행한다.

```bash
MPLBACKEND=Agg .venv/bin/python \
  review-notes/assets/2026-08-27_optimizer-and-regularization-review/generate_figures.py
```

검증 환경: Python 3.13.5, scikit-learn 1.9.0, pandas 3.0.5, NumPy 2.5.2, Matplotlib 3.11.1. 생성 스크립트는 원본 노트북과 CSV를 변경하지 않는다.
