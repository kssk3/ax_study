# 3장 2강 최종 복습 노트: 로지스틱 회귀·교차 검증·스케일링

대상 코드: `02.ipynb`, `lesson02.ipynb`, `Iris.csv`

## 한 문장 목표

**로지스틱 회귀가 점수를 확률로 바꾸는 원리부터, 데이터 분할·교차 검증·스케일링을 안전한 순서로 적용하는 방법까지 한 흐름으로 이해한다.**

---

## 1. 먼저 전체 순서를 잡기

머신러닝에서 가장 중요한 질문은 “언제 `fit`하고, 언제 `transform`하는가?”다. 아래 순서를 기준으로 기억한다.

```text
원본 데이터 X, y
   │
   ├─ 1. train / test 분할 ─────────── 테스트 세트는 마지막까지 숨김
   │
   ├─ 2. 전처리기.fit(X_train) ─────── 평균·표준편차 등의 규칙을 훈련 데이터만 보고 학습
   │   ├─ scaler.transform(X_train)
   │   └─ scaler.transform(X_test) ─── 테스트는 같은 규칙으로 변환만 함
   │
   ├─ 3. model.fit(X_train_scaled, y_train)
   │
   └─ 4. model.predict(X_test_scaled) → 최종 테스트 정확도
```

| 메서드 | 뜻 | 사용 시점 |
| --- | --- | --- |
| `fit()` | 데이터에서 규칙을 배움. `StandardScaler`라면 평균·표준편차를 계산 | **훈련 데이터에만** |
| `transform()` | 이미 배운 규칙으로 값을 변환 | 훈련·검증·테스트·새 입력 모두 |
| `fit_transform()` | `fit()` 뒤 `transform()`을 바로 수행 | 훈련 데이터에만 |
| `model.fit()` | 전처리된 훈련 특성과 정답으로 모델 파라미터 학습 | 훈련 데이터에만 |

> 시험지를 미리 보고 공부하면 성적이 공정하지 않은 것처럼, 테스트 데이터의 평균·표준편차를 스케일러가 미리 알면 **데이터 누수**다.

---

## 2. `02.ipynb`와 `lesson02.ipynb`가 하는 일

두 노트북은 Iris(붓꽃) 데이터를 이용해 로지스틱 회귀를 연습한다.

| 실습 | 입력 특성 X | 정답 y | 목적 |
| --- | --- | --- | --- |
| 이진 분류 | 꽃잎 길이·너비, 두 품종만 | `0`, `1` | 두 클래스를 구분 |
| 다중 분류 | 꽃받침 길이·너비 | `Species` | 세 품종을 구분 |
| 특성 확장 비교 | 꽃받침 2개 vs 꽃받침+꽃잎 4개 | `Species` | 정보가 늘었을 때 성능 비교 |

`LogisticRegression`의 `y`에는 `'Iris-versicolor'`처럼 **문자열 레이블을 그대로 넣어도 된다.** 문자열 오류가 난다면 보통 정답 `y`가 아니라 입력 `X`에 `Species` 열이 섞여 들어간 경우다.

---

## 3. 로지스틱 회귀는 무엇을 학습하나?

모델은 입력 특성의 가중치 `w`와 편향 `b`를 학습해 클래스별 점수(logit)를 만든다.

$$
z = w_1x_1 + w_2x_2 + \cdots + b
$$

- 이진 분류: logit을 시그모이드로 바꿔 클래스 1일 확률을 구한다.
- 다중 분류: 클래스별 logit을 소프트맥스로 바꿔 확률 합이 1인 분포를 만든다.

```python
model = LogisticRegression(max_iter=1000)
model.fit(X_train, y_train)
predictions = model.predict(X_test)
```

`max_iter=1000`은 최적화 반복 횟수의 상한이다. 경고 없이 안정적으로 수렴할 시간을 충분히 주려는 설정이다.

---

## 4. 시그모이드·소프트맥스·크로스 엔트로피

### 이진 분류: 시그모이드

선택지가 두 개일 때, 하나의 logit `z`를 `0~1` 확률로 바꾼다.

$$
\sigma(z) = \frac{1}{1 + e^{-z}}
$$

| `z` | 시그모이드 결과 | 뜻 |
| ---: | ---: | --- |
| 매우 작은 음수 | 0에 가까움 | 클래스 1일 가능성이 낮음 |
| 0 | 0.5 | 두 클래스가 같은 정도로 가능 |
| 매우 큰 양수 | 1에 가까움 | 클래스 1일 가능성이 높음 |

### 다중 분류: 소프트맥스

세 품종처럼 서로 배타적인 클래스가 여러 개면, 클래스별 점수를 모두 확률로 정규화한다.

$$
P(y=i\mid x) = \frac{e^{z_i}}{\sum_{j=1}^{C} e^{z_j}}
$$

예를 들어 `[0.02, 0.31, 0.67]`이라면 세 번째 품종의 확률이 가장 높고, 세 값의 합은 `1.00`이다. Iris 다중 분류는 이 구조에 해당한다.

### 크로스 엔트로피: 틀린 확신에 큰 벌점

이진 분류의 손실은 다음과 같다.

$$
L = -[y\log(\hat y) + (1-y)\log(1-\hat y)]
$$

실제 정답이 1인데 모델이 0.01이라고 예측하면 `-log(0.01)`이 커져 큰 손실이 발생한다. 즉 단순히 틀린 것보다 **틀린 답을 강하게 확신한 경우**를 더 크게 벌점 준다.

`scikit-learn`의 `LogisticRegression`은 클래스 수를 보고 이진/다중 분류에 맞는 로그 손실을 내부적으로 처리한다. 그래서 별도로 시그모이드·소프트맥스·손실 함수를 지정하지 않아도 된다.

---

## 5. 원-핫 인코딩은 언제 쓰나?

입력값이 `사과`, `바나나`, `딸기`처럼 순서가 없는 범주라면, 숫자 1·2·3을 그대로 부여하면 가짜 크기·거리 관계를 만들 수 있다. 원-핫 인코딩은 범주별 열을 만들고 해당 열만 1로 표시한다.

```python
from sklearn.preprocessing import OneHotEncoder

encoder = OneHotEncoder(sparse_output=False)
X_fruit = encoder.fit_transform(data[["과일"]])
```

다만 Iris의 `Species`는 **입력 특성이 아니라 정답 `y`**다. `LogisticRegression`에는 문자열 레이블을 그대로 전달해도 되며, `y`를 원-핫 인코딩할 필요가 없다. 범주형 **입력** 열이 있을 때만 원-핫 인코딩을 고려한다.

범주가 수천·수만 개면 원-핫 열도 매우 많아져 대부분이 0인 희소 행렬이 된다. 이때는 희소 표현을 유지하거나, 딥러닝에서는 임베딩을 고려한다.

---

## 6. 스케일링은 정확히 무엇인가?

`StandardScaler`는 각 특성을 평균 0, 표준편차 1 근처가 되도록 바꾼다.

$$
x_{scaled} = \frac{x - \mu_{train}}{\sigma_{train}}
$$

여기서 핵심은 `μ_train`, `σ_train`이다. **훈련 세트에서 계산한 평균과 표준편차**를 검증·테스트·새 데이터에도 똑같이 쓴다.

### 스케일링 전후의 Iris 네 특성

![Iris 특성의 스케일링 전후 분포](2026-08-28_logistic-regression-scaling-review/2026-08-28_iris-feature-scales-before-after.png)

관찰: 원본 특성은 모두 cm 단위지만, 길이·너비와 꽃받침·꽃잎 사이의 값 범위가 다르다. 표준화 후에는 서로 비교 가능한 중심(0)과 단위(표준편차 1)에 맞춰진다. 이 그림은 전체 Iris 데이터로 분포를 보여 주기 위한 시각화이며, 실제 모델 평가에서는 아래 코드처럼 **훈련 데이터에서만 스케일러를 `fit`**해야 한다.

### 언제 스케일링을 우선 고려할까?

| 모델/상황 | 일반적인 판단 | 이유 |
| --- | --- | --- |
| 로지스틱 회귀, 선형 회귀, Ridge/Lasso | 권장 | 계수 크기·규제·최적화가 특성 단위에 영향을 받음 |
| KNN, K-Means, SVM | 거의 필수 | 거리 또는 내적에 큰 단위 특성이 과도하게 영향 |
| 신경망 | 보통 권장 | 경사하강법이 더 안정적으로 수렴 |
| 결정 트리, 랜덤 포레스트, XGBoost 계열 | 대개 불필요 | 임계값 분기로 동작해 단위 변화에 비교적 둔감 |
| 원-핫 인코딩 열 | 보통 하지 않음 | 이미 `0/1`이며 범주 여부를 뜻함 |
| 분류 정답 `y` | 하지 않음 | 품종은 숫자 크기가 아니라 클래스 이름 |

스케일링은 “반드시 점수를 올리는 버튼”이 아니다. 데이터·분할·모델 설정에 따라 정확도가 같거나 조금 낮을 수도 있다. 특히 이 Iris 데이터는 모두 cm 단위이고 작아서 차이가 크지 않을 수 있다. 중요한 목적은 특정 큰 단위가 학습을 지배하지 않게 하고, 전처리 절차를 공정하게 유지하는 것이다.

---

## 7. Hold-out 방식: 교차 검증 없이 한 번 평가할 때

훈련 80%·테스트 20%로 한 번 분할하는 가장 기본적인 흐름이다.

```python
import pandas as pd
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import accuracy_score
from sklearn.model_selection import train_test_split
from sklearn.preprocessing import StandardScaler

df = pd.read_csv("Iris.csv")
X = df[["SepalLengthCm", "SepalWidthCm"]]
y = df["Species"]

# 1) 먼저 테스트 세트를 숨긴다.
X_train, X_test, y_train, y_test = train_test_split(
    X, y, test_size=0.2, random_state=42, stratify=y
)

# 2) 스케일러는 훈련 특성만 보고 평균·표준편차를 배운다.
scaler = StandardScaler()
X_train_scaled = scaler.fit_transform(X_train)  # fit + transform
X_test_scaled = scaler.transform(X_test)        # transform만

# 3) 변환된 훈련 특성으로 모델을 학습한다.
model = LogisticRegression(max_iter=1000)
model.fit(X_train_scaled, y_train)

# 4) 동일한 스케일 규칙이 적용된 테스트 특성으로 평가한다.
test_predictions = model.predict(X_test_scaled)
test_accuracy = accuracy_score(y_test, test_predictions)
print(f"테스트 정확도: {test_accuracy:.4f}")
```

### 절대로 피할 코드

```python
# 잘못된 예: 테스트 정보까지 평균·표준편차 계산에 참여한다.
X_scaled = StandardScaler().fit_transform(X)
X_train, X_test, y_train, y_test = train_test_split(X_scaled, y, ...)
```

분할 전에 전체 `X`로 `fit_transform()`하면 테스트 세트의 통계가 훈련에 섞인다. 테스트 성능이 실제보다 좋아 보일 수 있다.

---

## 8. 교차 검증에서는 `Pipeline`을 사용한다

교차 검증은 훈련 데이터를 5개 Fold로 나누고, 매번 다른 한 Fold를 검증용으로 쓴다. 이때 스케일러를 미리 전체 훈련 데이터에 `fit`하면, 각 검증 Fold의 통계가 나머지 Fold의 훈련에 새어 들어간다.

따라서 **스케일러와 모델을 `Pipeline`에 넣고 `cross_val_score`에 전달**한다.

```python
from sklearn.linear_model import LogisticRegression
from sklearn.model_selection import KFold, cross_val_score, train_test_split
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import StandardScaler

X = df[["SepalLengthCm", "SepalWidthCm", "PetalLengthCm", "PetalWidthCm"]]
y = df["Species"]

# 테스트 세트는 CV 시작 전에 먼저 분리한다.
X_train, X_test, y_train, y_test = train_test_split(
    X, y, test_size=0.2, random_state=42, stratify=y
)

pipeline = Pipeline([
    ("scaler", StandardScaler()),
    ("model", LogisticRegression(max_iter=1000)),
])

kf = KFold(n_splits=5, shuffle=True, random_state=42)
cv_scores = cross_val_score(pipeline, X_train, y_train, cv=kf)

print("Fold별 정확도:", cv_scores)
print(f"평균 검증 정확도: {cv_scores.mean():.4f}")

# CV가 끝난 뒤에는 전체 훈련 데이터에 다시 fit한다.
pipeline.fit(X_train, y_train)
print(f"최종 테스트 정확도: {pipeline.score(X_test, y_test):.4f}")
```

`Pipeline` 내부에서는 각 Fold마다 다음 일이 자동으로 일어난다.

```text
Fold 1의 훈련 부분 → scaler.fit → scaler.transform → model.fit
Fold 1의 검증 부분 → 같은 scaler로 transform만 → model.score

Fold 2도 새 scaler를 Fold 2의 훈련 부분에만 fit
...
```

분류에서는 클래스 비율까지 유지하는 `StratifiedKFold`가 대체로 더 적합하다. 과제에서 `KFold`를 요구하면 `KFold`를 쓰고, 실무 분류 검증에서는 다음을 자주 사용한다.

```python
from sklearn.model_selection import StratifiedKFold

cv = StratifiedKFold(n_splits=5, shuffle=True, random_state=42)
```

---

## 9. 두 특성 vs 네 특성: 무엇을 비교한 것인가?

`lesson02.ipynb`의 심화 실습은 다음을 비교한다.

```python
# 기준 모델: 꽃받침 2개
X_two = df[["SepalLengthCm", "SepalWidthCm"]]

# 확장 모델: 꽃받침 2개 + 꽃잎 2개
X_four = df[[
    "SepalLengthCm", "SepalWidthCm",
    "PetalLengthCm", "PetalWidthCm",
]]
```

같은 시드 42, 같은 층화 80/20 분할에서 네 특성 모델의 성능이 더 높다면, 꽃잎 정보가 품종을 구별하는 데 도움이 된다는 뜻이다. 그러나 특성을 무조건 늘린다고 항상 좋아지는 것은 아니다. 관련 없는 특성·노이즈가 늘면 과적합, 계산량 증가, 해석 어려움이 생길 수 있다.

---

## 10. 실행으로 확인한 결과

로컬 `Iris.csv`에서 시드 42, 층화 80/20 분할, `LogisticRegression(max_iter=1000)`으로 실행했다.

| 특성 | 스케일링 | 독립 테스트 정확도 |
| --- | --- | ---: |
| 꽃받침 2개 | 없음 | 0.7333 |
| 꽃받침 2개 | `StandardScaler` | 0.7333 |
| 꽃받침+꽃잎 4개 | 없음 | 0.9667 |
| 꽃받침+꽃잎 4개 | `StandardScaler` | 0.9333 |

네 특성을 사용하고, 훈련 120행 내부에서 `KFold(n_splits=5, shuffle=True, random_state=42)` 교차 검증을 하되 `Pipeline(StandardScaler → LogisticRegression)`을 사용한 관찰값은 다음과 같다.

```text
Fold별 정확도: [0.9583, 1.0000, 0.9167, 1.0000, 0.9583]
평균 검증 정확도: 0.9667
```

이 한 번의 작은 Iris 분할에서는 스케일링한 네 특성 모델의 테스트 정확도가 더 낮았다. 이는 스케일링이 나쁜 방법이라는 뜻이 아니다. 표본이 작고, 테스트 세트가 단 30행이며, 규제 강도와 분할에 따라 경계가 조금 달라질 수 있기 때문이다. 여러 시드·교차 검증을 함께 보고 판단한다.

---

## 11. 새 꽃 데이터를 예측할 때도 같은 스케일러를 쓴다

학습을 마친 뒤 새 입력 한 행을 예측할 때도 새 스케일러를 만들거나 `fit`하면 안 된다.

```python
# Hold-out 방식에서 이미 fit한 scaler와 model을 재사용
new_flower = [[5.1, 3.5]]
new_flower_scaled = scaler.transform(new_flower)
print(model.predict(new_flower_scaled))
```

`Pipeline`을 썼다면 더 간단하다. Pipeline이 내부 스케일러를 기억한다.

```python
new_flower = [[5.1, 3.5, 1.4, 0.2]]
print(pipeline.predict(new_flower))
```

---

## 12. 최종 체크리스트

1. `X`에는 숫자 특성만, `y`에는 정답 품종을 넣었는가?
2. `train_test_split(..., test_size=0.2, stratify=y, random_state=42)`로 테스트를 먼저 분리했는가?
3. 스케일링이 필요하다면 `scaler.fit(X_train)`만 했는가?
4. 테스트와 새 입력에는 `scaler.transform(...)`만 했는가?
5. 교차 검증에서 `Pipeline(StandardScaler(), LogisticRegression())`을 사용했는가?
6. CV 후 최종 모델을 훈련 데이터 전체에 다시 학습하고, 테스트 세트는 마지막에 한 번만 확인했는가?
7. 특성 수가 바뀐 모델을 비교할 때 같은 분할·같은 평가지표를 썼는가?

## 재현 방법

프로젝트 루트에서 다음 명령을 실행한다.

```bash
MPLBACKEND=Agg MPLCONFIGDIR=/private/tmp/logistic-scaling-mpl \
  .venv/bin/python \
  src/04_machine_learning/chapter03/2026-08-28_logistic-regression-scaling-review/generate_scaling_example.py
```

검증 환경: 프로젝트 `.venv`의 Python, pandas, scikit-learn, Matplotlib. 생성 스크립트는 원본 노트북과 `Iris.csv`를 변경하지 않는다.
