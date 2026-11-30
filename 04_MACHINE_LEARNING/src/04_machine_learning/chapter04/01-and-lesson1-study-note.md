# 4장 1강: PyTorch 기초와 심층 신경망 실습 노트

`01.ipynb`와 `lesson1.ipynb`의 Fashion-MNIST 분류 실습을 한 흐름으로 정리한 문서입니다. 목표는 `28 × 28` 흑백 의류 이미지를 받아 10개 클래스 중 하나로 분류하는 다층 퍼셉트론(MLP)을 만들고, 검증 손실을 기준으로 과적합을 제어하는 것입니다.

## 1. 핵심 학습 목표

- 은닉층과 비선형 활성화 함수가 필요한 이유를 설명한다.
- `loss.backward()`와 `optimizer.step()`의 역할을 구분한다.
- PyTorch로 데이터 준비, 학습, 검증, 조기 종료, 테스트 평가까지의 학습 루프를 작성한다.

### 처음 읽을 때의 큰 그림: “의류 감별 공장”

이 코드는 **옷 사진을 보고 무슨 종류인지 맞히는 신입 감별사**를 훈련하는 과정이라고 생각하면 좋습니다.

| 코드 속 대상 | 비유 | 실제 역할 |
| --- | --- | --- |
| 이미지 `images` | 옷 사진 묶음 | 모델에 넣는 입력 데이터 |
| 레이블 `labels` | 사진 뒷면의 정답 스티커 | 실제 의류 종류 번호 (`0`~`9`) |
| `model` | 옷을 분류하는 신입 감별사 | 사진을 보고 10개 종류의 점수를 만듦 |
| `loss` | 채점 결과의 오답 점수 | 예측이 정답과 얼마나 다른지 나타냄 |
| `backward()` | “왜 틀렸는지” 분석 보고서 | 각 가중치가 오답에 끼친 영향을 계산 |
| `optimizer.step()` | 감별사의 판단 기준 수정 | 분석 결과를 이용해 가중치를 실제로 변경 |

처음에는 감별사가 셔츠와 코트를 거의 구분하지 못합니다. 사진과 정답을 많이 보여 주고 틀린 이유를 조금씩 반영하면, **사진 → 점수 → 채점 → 수정**의 반복을 통해 점차 잘 맞히게 됩니다. 이 반복 한 바퀴가 학습의 핵심입니다.

## 2. 모델 구조와 파라미터

Fashion-MNIST의 이미지 한 장은 `1 × 28 × 28`이며, `Flatten`을 거치면 길이 `784`의 벡터가 됩니다.

```text
[배치, 1, 28, 28]
        │
     Flatten
        │
[배치, 784]
        │
Linear(784 → hidden_units) → ReLU → Dropout
        │
Linear(hidden_units → 10)
        │
logits [배치, 10]
```

단층 모델 `Linear(784, 10)`의 파라미터는 `784 × 10 + 10 = 7,850`개입니다. `hidden_units=128`인 다층 모델은 다음과 같이 총 `101,770`개입니다.

| 층 | 가중치 | 편향 | 소계 |
| --- | ---: | ---: | ---: |
| `Linear(784, 128)` | 100,352 | 128 | 100,480 |
| `Linear(128, 10)` | 1,280 | 10 | 1,290 |
| 합계 | | | **101,770** |

선형층만 연속으로 쌓아도 하나의 선형층으로 합칠 수 있습니다.

$$
W_2(W_1x+b_1)+b_2 = (W_2W_1)x + (W_2b_1+b_2)
$$

따라서 복잡한 비선형 경계를 학습하려면 은닉층 사이에 ReLU 같은 비선형 활성화 함수가 필요합니다. ReLU는 `f(x) = max(0, x)`이며, 양수 구간의 기울기가 1이어서 시그모이드보다 기울기 소실을 완화하는 데 도움이 됩니다.

### `Flatten`, `Linear`, `ReLU`, `Dropout`을 쉽게 읽기

- `Flatten`: `28 × 28` 바둑판처럼 생긴 사진을 일렬로 펼쳐 **784칸짜리 긴 설문지**로 만듭니다. 사진을 이해하는 단계가 아니라, 다음 계산에 맞는 모양으로 바꾸는 단계입니다.
- `Linear(784, 128)`: 설문지의 784개 숫자를 보고 128명의 작은 판정자가 각자 점수를 냅니다. 이 작은 판정자들이 은닉 뉴런입니다.
- `ReLU`: 음수 점수는 0으로 막고, 양수 점수만 통과시키는 **문지기**입니다. 이 문지기 덕분에 모델이 단순한 직선 규칙보다 복잡한 규칙을 배울 수 있습니다.
- `Dropout`: 학습 중에는 판정자 일부를 무작위로 잠시 쉬게 하는 **불시 결근 훈련**입니다. 몇 명에게만 의존하지 않고 여러 판정자가 역할을 나누도록 해 과적합을 줄입니다.
- `Linear(128, 10)`: 마지막으로 10개 의류 종류(티셔츠, 신발 등)에 대한 점수를 냅니다. 아직 확률이 아니라 “각 답을 얼마나 유력하게 보는지”를 나타내는 원시 점수(logits)입니다.

## 3. 두 노트북의 설정 비교

| 항목 | `01.ipynb` | `lesson1.ipynb` |
| --- | ---: | ---: |
| 배치 크기 | 32 | 64 |
| 은닉 뉴런 수 | 128 | 256 |
| Dropout 확률 | 0.2 | 0.5 |
| Adam 학습률 | 0.005 | 0.01 |
| 최대 epoch | 20 | 5 |
| 조기 종료 | `patience=3` | 저장 로직까지만 작성 |

두 설정 모두 학습 출발점으로 사용할 수 있지만, 설정을 한 번에 모두 크게 바꾸면 성능 변화의 원인을 알기 어렵습니다. 기준 설정을 먼저 실행한 뒤 배치 크기, 은닉 뉴런 수, 드롭아웃, 학습률을 한 항목씩 바꾸어 검증 손실을 비교합니다.

## 4. 데이터 준비

원본 훈련 데이터 60,000장을 훈련 50,000장과 검증 10,000장으로 고정 분할하고, 테스트 10,000장은 마지막 평가에만 사용합니다. `shuffle=True`는 훈련 데이터에만 적용합니다.

```python
import torch
from torch.utils.data import DataLoader, random_split
from torchvision import datasets
from torchvision.transforms import ToTensor

device = torch.device(
    "cuda" if torch.cuda.is_available()
    else "mps" if torch.backends.mps.is_available()
    else "cpu"
)
print(f"현재 디바이스: {device}")

raw_train_data = datasets.FashionMNIST(
    root="data", train=True, download=True, transform=ToTensor()
)
test_data = datasets.FashionMNIST(
    root="data", train=False, download=True, transform=ToTensor()
)

train_data, val_data = random_split(
    raw_train_data,
    [50_000, 10_000],
    generator=torch.Generator().manual_seed(42),
)

train_loader = DataLoader(train_data, batch_size=64, shuffle=True)
val_loader = DataLoader(val_data, batch_size=64, shuffle=False)
test_loader = DataLoader(test_data, batch_size=64, shuffle=False)
```

### 데이터 준비 코드 한 줄씩 읽기

- `datasets.FashionMNIST(...)`: 연습용 옷 사진 상자를 준비합니다. `train=True`는 60,000장짜리 학습용 상자, `train=False`는 마지막 시험용 상자입니다.
- `ToTensor()`: 픽셀 값을 PyTorch가 계산할 수 있는 텐서로 바꿉니다. 이때 보통 픽셀값 `0~255`는 `0~1` 범위가 됩니다.
- `random_split(...)`: 학습용 상자에서 일부를 꺼내 **모의고사(검증 데이터)** 용으로 따로 둡니다. `manual_seed(42)`는 실행할 때마다 같은 사진들이 모의고사로 가도록 번호표를 고정하는 장치입니다.
- `DataLoader(...)`: 사진을 한 장씩이 아니라 `batch_size=64`장씩 전달하는 **사진 배달 상자**입니다. 한 번에 너무 많은 사진을 들고 가지 않으면서도 계산 장치가 여러 장을 함께 처리하게 합니다.
- `shuffle=True`: 학습용 사진 순서를 매 epoch마다 섞습니다. 교재의 문제 순서만 외우는 대신, 옷의 특징 자체를 배우게 돕습니다.

## 5. 모델, 손실 함수, 옵티마이저

마지막 계층은 확률이 아닌 **logits**를 반환합니다. `nn.CrossEntropyLoss()`가 내부에서 수치적으로 안정적인 방식으로 `log_softmax` 처리를 하므로, 모델 마지막에 `Softmax`를 추가하지 않습니다.

```python
import torch.nn as nn
import torch.optim as optim


class AdvancedFashionClassifier(nn.Module):
    def __init__(self, hidden_units=128, dropout=0.2):
        super().__init__()
        self.layers = nn.Sequential(
            nn.Flatten(),
            nn.Linear(28 * 28, hidden_units),
            nn.ReLU(),
            nn.Dropout(p=dropout),
            nn.Linear(hidden_units, 10),
        )

    def forward(self, x):
        return self.layers(x)


model = AdvancedFashionClassifier(hidden_units=128, dropout=0.2).to(device)
criterion = nn.CrossEntropyLoss()
optimizer = optim.Adam(model.parameters(), lr=0.005)

total_params = sum(p.numel() for p in model.parameters() if p.requires_grad)
print(f"학습 가능한 파라미터: {total_params:,}개")
```

### 모델 코드 한 줄씩 읽기

`class AdvancedFashionClassifier(nn.Module)`은 “이 모델은 어떤 부품으로 만들고, 입력이 오면 어떤 순서로 처리할지”를 적는 설계도입니다.

- `__init__`: 감별사를 만들 때 필요한 부품을 조립하는 곳입니다. 여기서는 펼치기, 첫 번째 판정층, ReLU, Dropout, 마지막 판정층을 준비합니다.
- `forward(self, x)`: 실제 사진 `x`가 들어왔을 때 부품을 통과하는 경로입니다. `return self.layers(x)`는 준비한 부품들을 위에서 아래 순서대로 실행한다는 뜻입니다.
- `.to(device)`: 모델과 사진을 같은 작업대(CPU, GPU, 또는 Mac의 MPS)에 올립니다. 둘의 작업대가 다르면 함께 계산할 수 없습니다.
- `criterion = nn.CrossEntropyLoss()`: 감별사의 10개 점수와 정답 스티커를 비교하는 채점기입니다. 낮을수록 잘 맞힌 것입니다.
- `optimizer = optim.Adam(...)`: 채점 결과를 바탕으로 감별사의 내부 판단 기준을 조정하는 코치입니다. `lr`은 한 번 수정할 때의 보폭입니다.

## 6. 한 미니배치가 학습되는 순서

1. `model.train()`으로 학습 모드로 전환해 Dropout을 활성화합니다.
2. `optimizer.zero_grad()`로 이전 배치에서 누적된 기울기를 비웁니다.
3. `logits = model(images)`로 순전파를 수행합니다.
4. `loss = criterion(logits, labels)`로 손실을 계산합니다.
5. `loss.backward()`가 각 파라미터의 `.grad`에 기울기를 기록합니다.
6. `optimizer.step()`이 학습률과 기울기를 사용해 실제 파라미터를 갱신합니다.

역전파는 기울기를 **계산**하고, 옵티마이저는 그 기울기로 파라미터를 **갱신**합니다. 기본 SGD의 갱신식은 다음과 같습니다.

$$
W \leftarrow W - \eta \frac{\partial L}{\partial W}
$$

### 가장 중요한 여섯 줄: 채점하고 고치기

```python
optimizer.zero_grad()  # 지난번 분석 메모를 지운다.
logits = model(images) # 사진을 보고 10개 종류의 점수를 낸다.
loss = criterion(logits, labels)  # 점수와 정답을 비교해 오답 정도를 잰다.
loss.backward()        # 어떤 내부 판단 기준이 오답에 영향을 줬는지 계산한다.
optimizer.step()       # 그 결과를 반영해 판단 기준을 아주 조금 고친다.
```

`zero_grad()`가 먼저 필요한 이유는 PyTorch가 기울기 메모를 기본적으로 누적하기 때문입니다. 이전 시험의 오답 분석과 이번 시험의 분석을 섞지 않으려면, 새 미니배치를 시작할 때 지워야 합니다.

## 7. 검증과 조기 종료를 포함한 학습 루프

검증에서는 `model.eval()`과 `torch.no_grad()`를 함께 사용합니다. 이는 Dropout을 끄고 기울기 추적을 생략해 평가 결과를 안정화하고 메모리를 절약합니다. 아래 코드는 검증 손실이 개선될 때만 가중치를 저장하고, `patience`회 연속 개선되지 않으면 종료합니다.

### 학습·검증·테스트는 각각 다른 시험입니다

- **학습 데이터**: 정답을 공개하고 반복 연습하는 문제집입니다. 이 데이터로 가중치를 고칩니다.
- **검증 데이터**: 정답을 고치는 데 직접 쓰지는 않는 모의고사입니다. 학습을 언제 멈출지와 설정을 고르는 데 사용합니다.
- **테스트 데이터**: 모든 선택이 끝난 뒤 한 번만 보는 실전 시험입니다. 테스트 결과를 보고 설정을 다시 바꾸면 실전 문제를 미리 본 셈이 됩니다.

`patience=3`은 “모의고사 점수가 3번 연속 좋아지지 않으면, 이제는 연습을 더 해도 도움이 적다고 보고 멈춘다”는 규칙입니다. `best_state`는 모의고사 성적이 가장 좋았던 날의 감별사 상태를 사진으로 저장해 두는 것과 같습니다.

```python
from copy import deepcopy

max_epochs = 20
patience = 3
wait = 0
best_val_loss = float("inf")
best_state = None
train_losses = []
val_losses = []

for epoch in range(1, max_epochs + 1):
    model.train()
    train_loss_sum = 0.0
    train_count = 0

    for images, labels in train_loader:
        images, labels = images.to(device), labels.to(device)

        optimizer.zero_grad()
        logits = model(images)
        loss = criterion(logits, labels)
        loss.backward()
        optimizer.step()

        train_loss_sum += loss.item() * labels.size(0)
        train_count += labels.size(0)

    train_loss = train_loss_sum / train_count
    train_losses.append(train_loss)

    model.eval()
    val_loss_sum = 0.0
    val_count = 0
    with torch.no_grad():
        for images, labels in val_loader:
            images, labels = images.to(device), labels.to(device)
            logits = model(images)
            loss = criterion(logits, labels)
            val_loss_sum += loss.item() * labels.size(0)
            val_count += labels.size(0)

    val_loss = val_loss_sum / val_count
    val_losses.append(val_loss)
    print(f"epoch {epoch:02d} | train: {train_loss:.4f} | val: {val_loss:.4f}")

    if val_loss < best_val_loss:
        best_val_loss = val_loss
        best_state = deepcopy(model.state_dict())
        wait = 0
    else:
        wait += 1
        if wait >= patience:
            print(f"조기 종료: {patience}회 연속 검증 손실이 개선되지 않았습니다.")
            break
```

배치 손실을 단순히 `len(loader)`로 나누는 방식도 모든 배치 크기가 같다면 거의 문제없습니다. 다만 마지막 배치의 크기가 다를 수 있으므로, 위처럼 `loss × 배치 크기`를 누적한 뒤 전체 샘플 수로 나누면 정확한 데이터셋 평균 손실을 얻습니다.

## 8. 최적 가중치 복원과 테스트 평가

테스트 세트는 드롭아웃 확률이나 종료 시점을 선택하는 데 쓰지 않습니다. 검증 손실이 가장 낮았던 가중치를 복원한 뒤 한 번 평가합니다.

```python
model.load_state_dict(best_state)
model.eval()

correct = 0
total = 0
with torch.no_grad():
    for images, labels in test_loader:
        images, labels = images.to(device), labels.to(device)
        logits = model(images)
        predictions = logits.argmax(dim=1)
        correct += (predictions == labels).sum().item()
        total += labels.size(0)

test_accuracy = correct / total
print(f"테스트 정확도: {test_accuracy:.2%}")
```

## 9. 손실 곡선 해석

```python
import matplotlib.pyplot as plt

plt.plot(train_losses, marker="o", label="Train loss")
plt.plot(val_losses, marker="s", label="Validation loss")
plt.xlabel("Epoch")
plt.ylabel("Loss")
plt.legend()
plt.grid(True, linestyle=":")
plt.show()
```

| 관찰 | 해석 | 우선 대응 |
| --- | --- | --- |
| 훈련·검증 손실 모두 높음 | 과소적합 또는 학습 부족 | epoch/모델 용량을 늘리고 학습률 점검 |
| 훈련 손실만 계속 낮고 검증 손실이 상승 | 과적합 | Dropout, 조기 종료, weight decay 고려 |
| 두 손실이 함께 감소 후 안정 | 일반화가 비교적 양호 | 최저 검증 손실 가중치로 테스트 평가 |

## 10. 실습 점검 질문

1. 선형 계층만 여러 개 쌓아도 복잡한 패턴을 학습할 수 없는 이유는 무엇인가?
2. `loss.backward()`와 `optimizer.step()`은 각각 무엇을 하는가?
3. `CrossEntropyLoss` 앞에 `Softmax`를 추가하지 않는 이유는 무엇인가?
4. 검증과 테스트에서 `model.eval()`을 호출해야 하는 이유는 무엇인가?
5. 조기 종료 판단에 테스트 세트가 아니라 검증 세트를 써야 하는 이유는 무엇인가?

정답 핵심: (1) 선형 변환의 합성은 다시 선형 변환이기 때문입니다. (2) 전자는 기울기 계산, 후자는 파라미터 갱신입니다. (3) 손실 함수가 logits를 직접 받아 내부 처리하기 때문입니다. (4) Dropout 같은 학습 전용 계층의 동작을 평가 모드로 바꾸기 위해서입니다. (5) 테스트 세트는 최종 일반화 성능을 공정하게 측정하기 위해 남겨두어야 합니다.
